import { calendarKey, dayLabel, formatDay, monthTitle } from '../dateFormat';

describe('formatDay', () => {
  it('formats a YYYY-MM-DD day in Catalan and Spanish without shifting it', () => {
    expect(formatDay('2026-12-20', 'ca')).toBe('dg., 20 de des. 2026');
    expect(formatDay('2026-12-20', 'es')).toBe('dom, 20 dic 2026');
    expect(formatDay('2027-01-01', 'ca')).toMatch(/^dv\., 1 de gen\. 2027$/);
  });

  it('returns an empty string for empty or invalid values', () => {
    expect(formatDay('', 'ca')).toBe('');
    expect(formatDay('2026-02-31', 'ca')).toBe('');
  });
});

describe('dayLabel / monthTitle', () => {
  it('spells the full date for screen readers', () => {
    expect(dayLabel('2026-12-20', 'ca')).toBe('diumenge, 20 de desembre del 2026');
    expect(dayLabel('2026-12-20', 'es')).toBe('domingo, 20 de diciembre de 2026');
  });

  it('capitalises the month title', () => {
    expect(monthTitle(2027, 2, 'ca')).toBe('Març del 2027');
    expect(monthTitle(2027, 2, 'es')).toBe('Marzo de 2027');
  });
});

describe('calendarKey', () => {
  const day = '2026-12-14';
  it('moves the focus with the arrows, Home/End and PageUp/PageDown', () => {
    expect(calendarKey(day, 'ArrowRight')).toEqual({ focus: '2026-12-15' });
    expect(calendarKey(day, 'ArrowLeft')).toEqual({ focus: '2026-12-13' });
    expect(calendarKey(day, 'ArrowDown')).toEqual({ focus: '2026-12-21' });
    expect(calendarKey(day, 'ArrowUp')).toEqual({ focus: '2026-12-07' });
    expect(calendarKey('2026-12-31', 'ArrowRight')).toEqual({ focus: '2027-01-01' });
    expect(calendarKey(day, 'Home')).toEqual({ focus: '2026-12-14' }); // a Monday
    expect(calendarKey(day, 'End')).toEqual({ focus: '2026-12-20' });
    expect(calendarKey(day, 'PageDown')).toEqual({ focus: '2027-01-14' });
    expect(calendarKey('2027-03-31', 'PageUp')).toEqual({ focus: '2027-02-28' });
  });

  it('keeps the focus inside min/max', () => {
    expect(calendarKey(day, 'ArrowDown', undefined, '2026-12-18')).toEqual({ focus: '2026-12-18' });
    expect(calendarKey(day, 'ArrowUp', '2026-12-10')).toEqual({ focus: '2026-12-10' });
  });

  it('selects with Enter/space and closes with Escape', () => {
    expect(calendarKey(day, 'Enter')).toEqual({ select: day });
    expect(calendarKey(day, ' ')).toEqual({ select: day });
    expect(calendarKey(day, 'Escape')).toEqual({ close: true });
    expect(calendarKey(day, 'a')).toBeNull();
  });
});
