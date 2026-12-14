import type { TFunction } from 'i18next';
import { NO_OUTING_DETAILS } from '@/test/events';

import { dayParts, durationHours } from '../dates';
import { chipKindFor, gearItems, outingStats, placesInfo } from '../presentation';
import type { EventRow } from '../types';

const t = ((k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k)) as unknown as TFunction;

function event(over: Partial<EventRow>): EventRow {
  return {
    id: 'e1', title: 'Event', type: 'official_outing', starts_at: '2026-12-12T07:00:00Z', ends_at: null,
    location: '', destination: '', meeting_point: '', description: '', difficulty: '', discipline: null, gear: '',
    is_public: true, max_places: null, cover_path: null, minutes_path: null, minutes_text: null, ...NO_OUTING_DETAILS, created_by: null,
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
    expect(stats.map((s) => s.label)).toEqual(['events.stats.date', 'events.stats.time']);
    expect(stats.every((s) => s.value !== '—' && s.value.trim() !== '')).toBe(true);
  });
  it('adds difficulty, duration and discipline when they are set', () => {
    const stats = outingStats(
      event({ difficulty: 'hard', ends_at: '2026-12-12T15:00:00Z', discipline: 'hiking' }),
      'ca',
      t,
    );
    expect(stats.map((s) => s.label)).toEqual([
      'events.stats.date',
      'events.stats.time',
      'events.stats.difficulty',
      'events.stats.duration',
      'events.stats.discipline',
    ]);
    expect(stats.find((s) => s.label === 'events.stats.duration')?.value).toBe('8 h');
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
  it('splits the gear text into a checklist', () => {
    expect(gearItems('Crampons, piolet\nCasc;  frontal ')).toEqual(['Crampons', 'piolet', 'Casc', 'frontal']);
    expect(gearItems('   ')).toEqual([]);
  });
});

describe('splitTitle', () => {
  it('splits the headline on the first ": "', () => {
    const { splitTitle } = jest.requireActual('../presentation');
    expect(splitTitle('Pedraforca: per la canal: nord')).toEqual(['Pedraforca', 'per la canal: nord']);
    expect(splitTitle('Rocobloc')).toEqual(['Rocobloc', '']);
  });
});
