import { directionsUrl, pinOf, placeFieldsFor, placeFormValues, routeDirectionsUrl } from '../places';
import type { EventRow } from '../types';
import { NO_PLACES } from '@/test/events';

const row = {
  ...NO_PLACES,
  location: 'Masia de la Guineueta',
  meeting_point: 'Metro Llucmajor',
  destination: 'Pedraforca',
} as unknown as EventRow;

describe('directionsUrl', () => {
  it('uses the coordinates when the place has a pin', () => {
    expect(directionsUrl({ text: 'Masia', lat: 41.441, lng: 2.17 })).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=41.441,2.17',
    );
  });
  it('falls back to a search of the text', () => {
    expect(directionsUrl({ text: ' Plaça Major, Vic ', lat: null, lng: null })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Pla%C3%A7a%20Major%2C%20Vic',
    );
  });
  it('is null without text or pin', () => {
    expect(directionsUrl({ text: '  ', lat: null, lng: null })).toBeNull();
  });
});

describe('placeFieldsFor', () => {
  it('meetings and events have one "On es fa" field', () => {
    expect(placeFieldsFor('meeting').map((f) => f.name)).toEqual(['location']);
    expect(placeFieldsFor('event')).toEqual([
      { name: 'location', label: 'events.form.location', hint: 'events.form.locationHint' },
    ]);
  });
  it('outings have destination and meeting point, no location', () => {
    expect(placeFieldsFor('official_outing').map((f) => f.name)).toEqual(['destination', 'meetingPoint']);
    expect(placeFieldsFor('private_outing')[1]).toEqual({
      name: 'meetingPoint',
      label: 'events.form.meetingPoint',
      hint: 'events.form.meetingPointHint',
    });
  });
});

describe('placeFormValues', () => {
  it('maps the row pins and Wikiloc track to the form (the GPX tracks come from event_tracks)', () => {
    expect(
      placeFormValues({ ...row, meeting_lat: 41.437, meeting_lng: 2.166, track_url: 'https://www.wikiloc.com/x-1', track_urls: ['https://www.wikiloc.com/x-1', 'https://www.wikiloc.com/y-2'], track_path: 'e1/r.gpx' }),
    ).toEqual({
      locationLat: null,
      locationLng: null,
      meetingLat: 41.437,
      meetingLng: 2.166,
      destinationLat: null,
      destinationLng: null,
      trackUrls: ['https://www.wikiloc.com/x-1', 'https://www.wikiloc.com/y-2'],
    });
  });
});

describe('pinOf', () => {
  it('is the pin of a place, or null without one', () => {
    expect(pinOf({ lat: 41.4, lng: 2.1 })).toEqual({ lat: 41.4, lng: 2.1 });
    expect(pinOf({ lat: 41.4, lng: null })).toBeNull();
    expect(pinOf({ lat: null, lng: null })).toBeNull();
  });
});

describe('routeDirectionsUrl', () => {
  it('asks Google Maps for directions from the meeting pin to the destination pin', () => {
    expect(routeDirectionsUrl({ lat: 41.437, lng: 2.166 }, { lat: 42.66, lng: 1.4 })).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=41.437,2.166&destination=42.66,1.4',
    );
  });
});
