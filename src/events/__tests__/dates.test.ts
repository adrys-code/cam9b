import { formatEventDate, isPast, madridToUtc, madridYear, utcToMadridParts } from '../dates';

describe('madridToUtc', () => {
  it('uses UTC+1 in winter', () => {
    expect(madridToUtc('2026-12-12', '08:00')).toBe('2026-12-12T07:00:00.000Z');
  });
  it('uses UTC+2 in summer', () => {
    expect(madridToUtc('2026-07-01', '08:00')).toBe('2026-07-01T06:00:00.000Z');
  });
  it('handles a time just after midnight that falls on the previous UTC day', () => {
    expect(madridToUtc('2026-07-01', '00:30')).toBe('2026-06-30T22:30:00.000Z');
  });
});

describe('utcToMadridParts', () => {
  it('returns the Madrid wall-clock date and time', () => {
    expect(utcToMadridParts('2026-07-01T06:00:00.000Z')).toEqual({ date: '2026-07-01', time: '08:00' });
  });
  it('shows midnight as 00:00', () => {
    expect(utcToMadridParts('2026-12-11T23:00:00.000Z')).toEqual({ date: '2026-12-12', time: '00:00' });
  });
  it('round-trips with madridToUtc', () => {
    const { date, time } = utcToMadridParts(madridToUtc('2026-03-29', '10:15'));
    expect({ date, time }).toEqual({ date: '2026-03-29', time: '10:15' });
  });
});

describe('formatEventDate', () => {
  it('includes the day number and the Madrid time', () => {
    const text = formatEventDate('2026-12-12T07:00:00Z', null, 'ca');
    expect(text).toContain('12');
    expect(text).toContain('08:00');
  });
  it('shows the end time on the same day', () => {
    const text = formatEventDate('2026-12-12T07:00:00Z', '2026-12-12T13:30:00Z', 'es');
    expect(text).toContain('08:00');
    expect(text).toContain('14:30');
  });
  it('shows the end day when it is another day', () => {
    const text = formatEventDate('2026-12-12T07:00:00Z', '2026-12-13T17:00:00Z', 'ca');
    expect(text).toContain('13');
    expect(text).toContain('18:00');
  });
});

describe('formatEventDate year', () => {
  it('includes the year when the current year is unknown (pre-render)', () => {
    expect(formatEventDate('2025-06-13T14:00:00Z', null, 'ca')).toContain('2025');
  });
  it('includes the year for an event in another year', () => {
    const ca = formatEventDate('2025-06-13T14:00:00Z', null, 'ca', 2026);
    expect(ca).toContain('13 de juny 2025');
    expect(ca).toContain('16:00');
    expect(formatEventDate('2025-06-13T14:00:00Z', null, 'es', 2026)).toContain('13 jun 2025');
  });
  it('omits the year for an event in the current year', () => {
    expect(formatEventDate('2026-06-13T14:00:00Z', null, 'ca', 2026)).not.toContain('2026');
  });
  it('includes the year when a multi-day event ends in another year', () => {
    const text = formatEventDate('2026-12-31T10:00:00Z', '2027-01-01T10:00:00Z', 'ca', 2026);
    expect(text).toContain('2027');
  });
});

describe('madridYear', () => {
  it('uses the Madrid year on New Year’s Eve night', () => {
    expect(madridYear(Date.parse('2026-12-31T23:30:00Z'))).toBe(2027);
  });
});

describe('isPast', () => {
  it('is true for an old date', () => {
    expect(isPast('2020-01-01T00:00:00Z')).toBe(true);
  });
  it('compares against the given now', () => {
    expect(isPast('2026-12-12T07:00:00Z', new Date('2026-12-01T00:00:00Z'))).toBe(false);
  });
});
