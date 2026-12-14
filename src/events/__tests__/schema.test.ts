import { eventSchema, toEventInsert, type EventFormValues } from '../schema';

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
    expect(ok({ trackUrl: 'https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678' })).toBe(true);
    expect(ok({ trackUrl: 'https://www.wikiloc.com/hiking-trails/pedraforca-12345678' })).toBe(true);
    expect(ok({ trackUrl: '' })).toBe(true);
    expect(ok({ trackUrl: 'http://www.wikiloc.com/hiking-trails/x-1' })).toBe(false);
    expect(ok({ trackUrl: 'https://wikiloc.com.evil.example/x' })).toBe(false);
    expect(ok({ trackUrl: 'https://example.com/route.gpx' })).toBe(false);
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
      location_lat: null,
      location_lng: null,
      meeting_lat: null,
      meeting_lng: null,
      destination_lat: null,
      destination_lng: null,
      track_url: null,
      track_path: null,
    });
  });
  it('sends the pins and the track, and null when cleared', () => {
    const v = toEventInsert({
      ...base,
      meetingLat: 41.437,
      meetingLng: 2.166,
      destinationLat: 42.239,
      destinationLng: 1.702,
      trackUrl: ' https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678 ',
      trackPath: 'e1/pedraforca.gpx',
    });
    expect(v).toMatchObject({
      meeting_lat: 41.437,
      meeting_lng: 2.166,
      destination_lat: 42.239,
      destination_lng: 1.702,
      location_lat: null,
      location_lng: null,
      track_url: 'https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678',
      track_path: 'e1/pedraforca.gpx',
    });
    expect(toEventInsert({ ...base, meetingLat: null, meetingLng: null, trackUrl: '', trackPath: null })).toMatchObject({
      meeting_lat: null,
      meeting_lng: null,
      track_url: null,
      track_path: null,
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
  it('forces visibility by type', () => {
    expect(toEventInsert({ ...base, type: 'private_outing', isPublic: true }).is_public).toBe(false);
    expect(toEventInsert({ ...base, type: 'official_outing', isPublic: false }).is_public).toBe(true);
    expect(toEventInsert({ ...base, type: 'event', isPublic: true }).is_public).toBe(true);
  });
});
