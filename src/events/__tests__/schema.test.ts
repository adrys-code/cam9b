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
