import { formatDockRange, formatShortRange } from '@/material/dates';

jest.mock('@/lib/useNow', () => ({ useNow: () => null }));

it('writes a range in a few characters for the availability chip', () => {
  expect(formatShortRange('2026-12-19', '2026-12-21')).toBe('19–21/12');
  expect(formatShortRange('2026-12-22', '2026-12-22')).toBe('22/12');
  expect(formatShortRange('2026-12-28', '2027-01-02')).toBe('28/12–2/1');
  expect(formatShortRange('2099-07-01', '2099-07-03')).toBe('1–3/7');
});

describe('formatDockRange', () => {
  it('writes the booking dates short, with the month name', () => {
    expect(formatDockRange('2027-01-09', '2027-01-11', 'ca')).toBe('9–11 gen.');
    expect(formatDockRange('2027-01-09', '2027-01-09', 'ca')).toBe('9 gen.');
    expect(formatDockRange('2026-12-28', '2027-01-02', 'ca')).toBe('28 des. – 2 gen.');
    expect(formatDockRange('2027-01-09', '2027-01-11', 'es')).toBe('9–11 ene');
  });
});
