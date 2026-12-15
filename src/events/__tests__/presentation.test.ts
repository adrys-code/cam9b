import type { TFunction } from 'i18next';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import { dayParts, durationHours } from '../dates';
import { chipKindFor, formatPrice, gearItems, itineraryItems, outingMeta, outingStats, placesInfo } from '../presentation';
import type { EventRow } from '../types';

const t = ((k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k)) as unknown as TFunction;

function event(over: Partial<EventRow>): EventRow {
  return {
    id: 'e1', title: 'Event', type: 'official_outing', starts_at: '2026-12-12T07:00:00Z', ends_at: null,
    location: '', destination: '', meeting_point: '', description: '', difficulty: '', discipline: null, gear: '',
    is_public: true, max_places: null, cover_path: null, minutes_path: null, minutes_text: null, minutes_updated_at: null, ...NO_OUTING_DETAILS, ...NO_PLACES, created_by: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...over,
  };
}

describe('dayParts', () => {
  it('gives the Madrid day, short month, weekday and month name', () => {
    // 23:30 UTC on the 11th is already the 12th in Madrid.
    const p = dayParts('2026-12-11T23:30:00Z', 'ca');
    expect(p.day).toBe('12');
    expect(p.year).toBe('2026');
    expect(p.month.toLowerCase()).toContain('des');
    expect(p.monthName.toLowerCase()).toBe('desembre');
    expect(p.weekday.toLowerCase()).toContain('ds');
    expect(dayParts('2026-12-12T07:00:00Z', 'es').monthName.toLowerCase()).toBe('diciembre');
  });
});

describe('durationHours', () => {
  it('is the length in hours when the event ends the same day', () => {
    expect(durationHours('2026-12-12T07:00:00Z', '2026-12-12T13:30:00Z')).toBe('6,5 h');
    expect(durationHours('2026-12-12T07:00:00Z', '2026-12-12T15:00:00Z')).toBe('8 h');
  });
  it('is null without an end, or across days', () => {
    expect(durationHours('2026-12-12T07:00:00Z', null)).toBeNull();
    expect(durationHours('2026-12-12T07:00:00Z', '2026-12-13T15:00:00Z')).toBeNull();
  });
});

describe('chipKindFor', () => {
  it('colours outings ink, events mustard and meetings as an outline', () => {
    expect(chipKindFor('official_outing')).toBe('ink');
    expect(chipKindFor('private_outing')).toBe('ink');
    expect(chipKindFor('event')).toBe('mustard');
    expect(chipKindFor('meeting')).toBe('outline');
  });
});

describe('outingStats', () => {
  it('shows only the stats the outing has: no dashes for km, desnivell…', () => {
    const stats = outingStats(event({}), 'ca', t);
    expect(stats.map((s) => s.label)).toEqual(['events.stats.date']);
    expect(stats.every((s) => s.value !== '—' && s.value.trim() !== '')).toBe(true);
  });
  it('shows Data, Dificultat, Distància, Desnivell, Durada when set', () => {
    const stats = outingStats(
      event({ difficulty: 'hard', distance_km: 12.5, elevation_gain_m: 1100, duration_text: '6 h', ends_at: '2026-12-12T15:00:00Z' }),
      'ca',
      t,
    );
    expect(stats.map((s) => s.label)).toEqual([
      'events.stats.date',
      'events.stats.difficulty',
      'events.stats.distance',
      'events.stats.elevation',
      'events.stats.duration',
    ]);
    expect(stats.slice(2).map((s) => s.value)).toEqual(['12,5 km', '+1.100 m', '6 h']);
  });
  it('falls back to the start/end length for the duration, and shows a zero distance', () => {
    const stats = outingStats(event({ ends_at: '2026-12-12T15:00:00Z', distance_km: 0 }), 'es', t);
    expect(stats.find((s) => s.label === 'events.stats.duration')?.value).toBe('8 h');
    expect(stats.find((s) => s.label === 'events.stats.distance')?.value).toBe('0 km');
  });
});

describe('outingMeta', () => {
  it('is "km · +m" with what the outing has', () => {
    expect(outingMeta(event({ distance_km: 14, elevation_gain_m: 950 }))).toBe('14 km · +950 m');
    expect(outingMeta(event({ elevation_gain_m: 2300 }))).toBe('+2.300 m');
    expect(outingMeta(event({}))).toBe('');
  });
  it('is empty for meetings and events', () => {
    expect(outingMeta(event({ type: 'meeting', distance_km: 3 }))).toBe('');
  });
});

describe('itineraryItems', () => {
  it('reads { time, text } rows and skips anything malformed', () => {
    expect(itineraryItems([{ time: ' 07:00 ', text: ' Sortida ' }, { text: 'Cim' }, { time: '9' }, 'x', null])).toEqual([
      { time: '07:00', text: 'Sortida' },
      { time: '', text: 'Cim' },
    ]);
    expect(itineraryItems({ time: '1', text: 'a' })).toEqual([]);
    expect(itineraryItems(undefined)).toEqual([]);
  });
});

describe('placesInfo', () => {
  it('counts free places from max_places and the accepted participants', () => {
    expect(placesInfo(10, 3)).toEqual({ max: 10, taken: 3, free: 7, full: false, pct: 30 });
    expect(placesInfo(4, 4)).toEqual({ max: 4, taken: 4, free: 0, full: true, pct: 100 });
  });
  it('is null when there is no limit', () => {
    expect(placesInfo(null, 3)).toBeNull();
  });
});

describe('gearItems', () => {
  it('makes one checklist item per non-empty line', () => {
    expect(gearItems('Crampons, piolet\n\n  Casc; frontal \nAigua')).toEqual(['Crampons, piolet', 'Casc; frontal', 'Aigua']);
    expect(gearItems('   ')).toEqual([]);
  });
  it('still splits an older single-line list on commas and semicolons', () => {
    expect(gearItems('Crampons, piolet; casc')).toEqual(['Crampons', 'piolet', 'casc']);
  });
});

describe('splitTitle', () => {
  it('splits the headline on the first ": "', () => {
    const { splitTitle } = jest.requireActual('../presentation');
    expect(splitTitle('Pedraforca: per la canal: nord')).toEqual(['Pedraforca', 'per la canal: nord']);
    expect(splitTitle('Rocobloc')).toEqual(['Rocobloc', '']);
  });
});

describe('formatPrice', () => {
  const t = ((k: string) => ({ 'events.page.free': 'Gratuït' })[k] ?? k) as unknown as TFunction;
  it('shows a bare number in euros and 0 as free', () => {
    expect(formatPrice('5', t)).toBe('5 €');
    expect(formatPrice(' 12 ', t)).toBe('12 €');
    expect(formatPrice('12,5', t)).toBe('12,50 €');
    expect(formatPrice('7.25', t)).toBe('7,25 €');
    expect(formatPrice('0', t)).toBe('Gratuït');
    expect(formatPrice('0,00', t)).toBe('Gratuït');
  });
  it('keeps any other text as typed (already with €, free text, extras)', () => {
    expect(formatPrice('5 €', t)).toBe('5 €');
    expect(formatPrice('Gratuït', t)).toBe('Gratuït');
    expect(formatPrice('10 € + bus', t)).toBe('10 € + bus');
  });
});
