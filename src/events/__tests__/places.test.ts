import { directionsUrl, placeFieldsFor, placeFormValues, placePins } from '../places';
import type { EventRow } from '../types';
import { noPlaces } from '@/test/eventFixtures';

const row = {
  ...noPlaces,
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
  it('maps the row pins and track to the form', () => {
    expect(
      placeFormValues({ ...row, meeting_lat: 41.437, meeting_lng: 2.166, track_url: 'https://www.wikiloc.com/x-1', track_path: 'e1/r.gpx' }),
    ).toEqual({
      locationLat: null,
      locationLng: null,
      meetingLat: 41.437,
      meetingLng: 2.166,
      destinationLat: null,
      destinationLng: null,
      trackUrl: 'https://www.wikiloc.com/x-1',
      trackPath: 'e1/r.gpx',
      trackFile: null,
    });
  });
});

describe('placePins', () => {
  it('lists the outing pins that exist', () => {
    expect(placePins({ ...row, meeting_lat: 41.4, meeting_lng: 2.1 })).toEqual([{ lat: 41.4, lng: 2.1 }]);
    expect(placePins(row)).toEqual([]);
  });
});
