import { groupByYear, hasMinutes, minutesDate, minutesStatus, type AdminMeeting } from '../meetings';

function meeting(over: Partial<AdminMeeting>): AdminMeeting {
  return {
    id: 'm',
    title: 'Junta',
    starts_at: '2026-06-01T18:00:00Z',
    is_public: true,
    minutes_text: null,
    minutes_path: null,
    minutes_updated_at: null,
    ...over,
  };
}

describe('groupByYear', () => {
  it('groups by Madrid year, newest year first and newest meeting first', () => {
    const groups = groupByYear([
      meeting({ id: 'a', starts_at: '2025-03-01T18:00:00Z' }),
      meeting({ id: 'b', starts_at: '2026-01-10T18:00:00Z' }),
      meeting({ id: 'c', starts_at: '2026-11-20T18:00:00Z' }),
      meeting({ id: 'd', starts_at: '2024-12-01T18:00:00Z' }),
    ]);
    expect(groups.map((g) => g.year)).toEqual([2026, 2025, 2024]);
    expect(groups[0].meetings.map((m) => m.id)).toEqual(['c', 'b']);
  });

  it('uses the Madrid year on New Year’s Eve night (23:30 UTC on 31 Dec is already next year)', () => {
    expect(groupByYear([meeting({ starts_at: '2025-12-31T23:30:00Z' })])[0].year).toBe(2026);
  });

  it('is empty with no meetings', () => {
    expect(groupByYear([])).toEqual([]);
  });
});

describe('minutes status', () => {
  it('has no minutes without text or file (blank text does not count)', () => {
    expect(hasMinutes(meeting({ minutes_text: '  ' }))).toBe(false);
    expect(minutesStatus(meeting({}))).toEqual({ kind: 'none' });
  });

  it('has minutes with a text or a file, with the last change', () => {
    expect(minutesStatus(meeting({ minutes_text: 'Acords', minutes_updated_at: '2026-12-15T10:00:00Z' }))).toEqual({
      kind: 'uploaded',
      updatedAt: '2026-12-15T10:00:00Z',
    });
    expect(minutesStatus(meeting({ minutes_path: 'm/1.pdf' }))).toEqual({ kind: 'uploaded', updatedAt: null });
  });
});

describe('minutesDate', () => {
  it('is a short Madrid date without "de"', () => {
    expect(minutesDate('2026-12-15T10:00:00Z', 'ca')).toBe('15 des. 2026');
    expect(minutesDate('2026-12-15T10:00:00Z', 'es')).toBe('15 dic 2026');
  });

  it('uses the Madrid day (23:30 UTC is the next day in Madrid)', () => {
    expect(minutesDate('2026-12-15T23:30:00Z', 'ca')).toBe('16 des. 2026');
  });

  it('drops the elided article before vowels too', () => {
    expect(minutesDate('2026-04-03T10:00:00Z', 'ca')).toBe('3 abr. 2026');
  });
});
