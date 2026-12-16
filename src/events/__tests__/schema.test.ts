import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import { eventSchema, toEventFormValues, toEventInsert, type EventFormValues } from '../schema';
import type { EventRow } from '../types';

const base: EventFormValues = {
  type: 'official_outing',
  title: 'Pedraforca',
  description: '',
  date: '2026-07-01',
  time: '08:00',
  endDate: '',
  endTime: '',
  location: '',
  destination: '',
  meetingPoint: '',
  gear: '',
  difficulty: '',
  maxPlaces: undefined,
  discipline: '',
  isPublic: true,
  whatsappUrl: '',
  distanceKm: '',
  elevationGainM: '',
  durationText: '',
  levelNotes: '',
  itinerary: [],
  priceMember: '',
  priceGuest: '',
  transport: '',
  guide: '',
};
const ok = (over: Partial<EventFormValues>) => eventSchema.safeParse({ ...base, ...over }).success;

describe('eventSchema', () => {
  it('accepts a minimal event', () => {
    expect(ok({})).toBe(true);
  });
  it('rejects a blank title', () => {
    expect(ok({ title: '   ' })).toBe(false);
  });
  it('rejects an invalid date or time', () => {
    expect(ok({ date: '2026-02-30' })).toBe(false);
    expect(ok({ time: '25:00' })).toBe(false);
  });
  it('rejects an end before the start', () => {
    expect(ok({ endDate: '2026-07-01', endTime: '07:00' })).toBe(false);
    expect(ok({ endDate: '2026-06-30', endTime: '10:00' })).toBe(false);
  });
  it('accepts an end time on the same day without end date', () => {
    expect(ok({ endTime: '14:00' })).toBe(true);
  });
  it('rejects zero places', () => {
    expect(ok({ maxPlaces: 0 })).toBe(false);
    expect(ok({ maxPlaces: 12 })).toBe(true);
  });
  it('only accepts WhatsApp group links', () => {
    expect(ok({ whatsappUrl: 'https://example.com' })).toBe(false);
    expect(ok({ whatsappUrl: 'https://chat.whatsapp.com/AbC' })).toBe(true);
  });
});

describe('eventSchema: map pins and track', () => {
  it('accepts a full pair or no pin at all', () => {
    expect(ok({ locationLat: 41.441, locationLng: 2.17 })).toBe(true);
    expect(ok({ locationLat: null, locationLng: null })).toBe(true);
    expect(ok({ meetingLat: 41.437, meetingLng: 2.166, destinationLat: 42.239, destinationLng: 1.702 })).toBe(true);
  });
  it('rejects half a pair, on the latitude field', () => {
    const r = eventSchema.safeParse({ ...base, meetingLat: 41.4, meetingLng: null });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ['meetingLat'], message: 'events.errors.coords' });
    expect(ok({ destinationLat: null, destinationLng: 2.1 })).toBe(false);
  });
  it('rejects coordinates out of range', () => {
    expect(ok({ locationLat: 91, locationLng: 2 })).toBe(false);
    expect(ok({ locationLat: 41, locationLng: -181 })).toBe(false);
  });
  it('only accepts https Wikiloc links as the track', () => {
    expect(ok({ trackUrls: ['https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678'] })).toBe(true);
    expect(ok({ trackUrls: ['https://www.wikiloc.com/hiking-trails/pedraforca-12345678'] })).toBe(true);
    expect(ok({ trackUrls: [''] })).toBe(true);
    expect(ok({ trackUrls: ['http://www.wikiloc.com/hiking-trails/x-1'] })).toBe(false);
    expect(ok({ trackUrls: ['https://wikiloc.com.evil.example/x'] })).toBe(false);
    expect(ok({ trackUrls: ['https://example.com/route.gpx'] })).toBe(false);
    // Every link of the list is checked.
    expect(ok({ trackUrls: ['https://ca.wikiloc.com/a-1', 'https://example.com/b'] })).toBe(false);
    expect(ok({ trackUrls: ['https://ca.wikiloc.com/a-1', '', 'https://es.wikiloc.com/b-2'] })).toBe(true);
  });
});

describe('eventSchema: outing details', () => {
  it('accepts distance and elevation as non-negative numbers (comma or dot decimals)', () => {
    expect(ok({ distanceKm: '12,5', elevationGainM: '1100' })).toBe(true);
    expect(ok({ distanceKm: '12.5' })).toBe(true);
    expect(ok({ distanceKm: '0', elevationGainM: '0' })).toBe(true);
  });
  it('rejects negative or non-numeric distance and elevation', () => {
    expect(ok({ distanceKm: '-3' })).toBe(false);
    expect(ok({ distanceKm: 'dotze' })).toBe(false);
    expect(ok({ elevationGainM: '-100' })).toBe(false);
    expect(ok({ elevationGainM: '10,5' })).toBe(false);
  });
  it('keeps the distance within numeric(6,1): one decimal, five digits', () => {
    expect(ok({ distanceKm: '99999,9' })).toBe(true);
    expect(ok({ distanceKm: '12,55' })).toBe(false);
    expect(ok({ distanceKm: '100000' })).toBe(false);
  });
  it('needs a text on every itinerary row that has a time; fully empty rows are fine', () => {
    expect(ok({ itinerary: [{ time: '07:00', text: 'Sortida' }, { time: '', text: '' }] })).toBe(true);
    expect(ok({ itinerary: [{ time: '', text: 'Cim' }] })).toBe(true);
    const r = eventSchema.safeParse({ ...base, itinerary: [{ time: '07:00', text: '  ' }] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ['itinerary', 0, 'text'], message: 'events.errors.itineraryText' });
  });
});

describe('toEventInsert: outing details', () => {
  it('maps the details, dropping empty itinerary rows and blanking empty text to null', () => {
    const v = toEventInsert({
      ...base,
      distanceKm: '12,5',
      elevationGainM: '1100',
      durationText: ' 6 h ',
      levelNotes: 'Bona forma física',
      itinerary: [{ time: ' 07:00 ', text: ' Sortida de Gósol ' }, { time: '', text: '' }, { time: '', text: 'Cim' }],
      priceMember: 'Gratuït',
      priceGuest: '5 €',
      transport: 'Cotxes compartits',
      guide: '  ',
    });
    expect(v).toMatchObject({
      distance_km: 12.5,
      elevation_gain_m: 1100,
      duration_text: '6 h',
      level_notes: 'Bona forma física',
      itinerary: [{ time: '07:00', text: 'Sortida de Gósol' }, { time: '', text: 'Cim' }],
      price_member: 'Gratuït',
      price_guest: '5 €',
      transport: 'Cotxes compartits',
      guide: null,
    });
  });
  it('does not store outing details on meetings and events', () => {
    const v = toEventInsert({ ...base, type: 'meeting', distanceKm: '12', guide: 'Anna', itinerary: [{ time: '', text: 'x' }] });
    expect(v).toMatchObject(NO_OUTING_DETAILS);
  });
});

describe('toEventFormValues', () => {
  const row: EventRow = {
    id: 'e1', type: 'official_outing', title: 'Pedraforca', description: '', cover_path: null,
    starts_at: '2026-07-01T06:00:00Z', ends_at: null, location: '', destination: '', meeting_point: 'Gósol',
    gear: 'Casc', difficulty: 'hard', max_places: 10, discipline: 'hiking', is_public: true, minutes_text: null, minutes_updated_at: null,
    minutes_path: null, created_by: null, created_at: '2026-06-01T00:00:00Z', updated_at: '2026-06-01T00:00:00Z',
    ...NO_OUTING_DETAILS, ...NO_PLACES,
  };
  it('turns a row back into form values', () => {
    const v = toEventFormValues(
      { ...row, distance_km: 12.5, elevation_gain_m: 1100, duration_text: '6 h', itinerary: [{ time: '07:00', text: 'Sortida' }], guide: 'Anna' },
      'https://chat.whatsapp.com/AbC',
    );
    expect(v).toMatchObject({
      date: '2026-07-01', time: '08:00', meetingPoint: 'Gósol', maxPlaces: 10, discipline: 'hiking',
      whatsappUrl: 'https://chat.whatsapp.com/AbC', distanceKm: '12,5', elevationGainM: '1100', durationText: '6 h',
      itinerary: [{ time: '07:00', text: 'Sortida' }], guide: 'Anna', priceMember: '', transport: '',
    });
  });
  it('round-trips through toEventInsert', () => {
    const full = { ...row, distance_km: 8, elevation_gain_m: 450, level_notes: 'Pas de grau II', price_guest: '5 €', itinerary: [{ time: '', text: 'Cim' }] };
    expect(toEventInsert(toEventFormValues(full, null))).toMatchObject({
      distance_km: 8, elevation_gain_m: 450, level_notes: 'Pas de grau II', price_guest: '5 €', itinerary: [{ time: '', text: 'Cim' }],
    });
  });
  it('ignores a malformed itinerary', () => {
    expect(toEventFormValues({ ...row, itinerary: { nope: true } }, null).itinerary).toEqual([]);
  });
});

describe('toEventInsert', () => {
  it('converts Madrid date/time to UTC and blanks to null', () => {
    expect(toEventInsert(base)).toEqual({
      type: 'official_outing',
      title: 'Pedraforca',
      description: '',
      starts_at: '2026-07-01T06:00:00.000Z',
      ends_at: null,
      location: '',
      destination: '',
      meeting_point: '',
      gear: '',
      difficulty: '',
      max_places: null,
      discipline: null,
      is_public: true,
      whatsapp_url: null,
      ...NO_OUTING_DETAILS,
      location_lat: null,
      location_lng: null,
      meeting_lat: null,
      meeting_lng: null,
      destination_lat: null,
      destination_lng: null,
      track_urls: [],
    });
  });
  it('sends the pins and the Wikiloc track, and null when cleared; never the legacy track_path', () => {
    const v = toEventInsert({
      ...base,
      meetingLat: 41.437,
      meetingLng: 2.166,
      destinationLat: 42.239,
      destinationLng: 1.702,
      trackUrls: [' https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678 ', '', 'https://ca.wikiloc.com/rutes-senderisme/gosolans-87654321'],
      tracks: [{ key: 't1', id: 't1', path: 'e1/pedraforca.gpx', name: 'Pedraforca' }],
    });
    expect(v).toMatchObject({
      meeting_lat: 41.437,
      meeting_lng: 2.166,
      destination_lat: 42.239,
      destination_lng: 1.702,
      location_lat: null,
      location_lng: null,
      track_urls: ['https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678', 'https://ca.wikiloc.com/rutes-senderisme/gosolans-87654321'],
    });
    // track_url follows the first link in the database (older apps); the app never writes it.
    expect(v).not.toHaveProperty('track_url');
    // saveTracks mirrors the first track into track_path; an event update never touches it.
    expect(v).not.toHaveProperty('track_path');
    expect(toEventInsert({ ...base, meetingLat: null, meetingLng: null, trackUrls: [] })).toMatchObject({
      meeting_lat: null,
      meeting_lng: null,
      track_urls: [],
    });
  });
  it('fills the optional fields when present', () => {
    const v = toEventInsert({
      ...base,
      title: '  Pedraforca ',
      endDate: '2026-07-02',
      endTime: '18:00',
      maxPlaces: 8,
      discipline: 'hiking',
      whatsappUrl: 'https://chat.whatsapp.com/AbC',
    });
    expect(v.title).toBe('Pedraforca');
    expect(v.ends_at).toBe('2026-07-02T16:00:00.000Z');
    expect(v.max_places).toBe(8);
    expect(v.discipline).toBe('hiking');
    expect(v.whatsapp_url).toBe('https://chat.whatsapp.com/AbC');
  });
  it('keeps the chosen visibility for every type but a private outing', () => {
    expect(toEventInsert({ ...base, type: 'official_outing', isPublic: false }).is_public).toBe(false);
    expect(toEventInsert({ ...base, type: 'official_outing', isPublic: true }).is_public).toBe(true);
    expect(toEventInsert({ ...base, type: 'event', isPublic: false }).is_public).toBe(false);
    expect(toEventInsert({ ...base, type: 'event', isPublic: true }).is_public).toBe(true);
    expect(toEventInsert({ ...base, type: 'meeting', isPublic: true }).is_public).toBe(true);
    expect(toEventInsert({ ...base, type: 'private_outing', isPublic: true }).is_public).toBe(false);
  });
});
