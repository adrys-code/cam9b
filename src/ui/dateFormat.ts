// Plain calendar days ('YYYY-MM-DD') for the date picker. Every Date here is built with Date.UTC and
// formatted in UTC, so a day never shifts with the browser's time zone.
export type Lang = 'ca' | 'es';

const LOCALES: Record<Lang, string> = { ca: 'ca-ES', es: 'es-ES' };
const shortFormat = { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } as const;
const shortNoYearFormat = { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' } as const;
const longFormat = { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const;
const monthFormat = { timeZone: 'UTC', month: 'long', year: 'numeric' } as const;
const formatters = {
  short: { ca: new Intl.DateTimeFormat(LOCALES.ca, shortFormat), es: new Intl.DateTimeFormat(LOCALES.es, shortFormat) },
  shortNoYear: {
    ca: new Intl.DateTimeFormat(LOCALES.ca, shortNoYearFormat),
    es: new Intl.DateTimeFormat(LOCALES.es, shortNoYearFormat),
  },
  long: { ca: new Intl.DateTimeFormat(LOCALES.ca, longFormat), es: new Intl.DateTimeFormat(LOCALES.es, longFormat) },
  month: { ca: new Intl.DateTimeFormat(LOCALES.ca, monthFormat), es: new Intl.DateTimeFormat(LOCALES.es, monthFormat) },
  monthName: {
    ca: new Intl.DateTimeFormat(LOCALES.ca, { timeZone: 'UTC', month: 'long' }),
    es: new Intl.DateTimeFormat(LOCALES.es, { timeZone: 'UTC', month: 'long' }),
  },
};

export const toLang = (language: string | undefined): Lang => (language?.startsWith('es') ? 'es' : 'ca');

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' → { year, month0, day } (no validation). */
export function parseDay(value: string): { year: number; month0: number; day: number } {
  const [y, m, d] = value.split('-').map(Number);
  return { year: y, month0: m - 1, day: d };
}

const utc = (value: string) => {
  const { year, month0, day } = parseDay(value);
  return new Date(Date.UTC(year, month0, day));
};

const toDay = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** A real calendar day written as YYYY-MM-DD. */
export function isValidDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDay(utc(value)) === value;
}

/** The day `n` days after (or before, if negative) `value`. */
export function addDays(value: string, n: number): string {
  const d = utc(value);
  d.setUTCDate(d.getUTCDate() + n);
  return toDay(d);
}

/** Same day of the month `n` months later, clamped to the month's last day (31 Mar - 1 → 28 Feb). */
export function addMonths(value: string, n: number): string {
  const { year, month0, day } = parseDay(value);
  const last = new Date(Date.UTC(year, month0 + n + 1, 0)).getUTCDate();
  return toDay(new Date(Date.UTC(year, month0 + n, Math.min(day, last))));
}

/** Field text: "dg., 20 de des. 2026" / "dom, 20 dic 2026". Empty for '' or an invalid day. */
export function formatDay(value: string, lang: Lang): string {
  return isValidDay(value) ? formatters.short[lang].format(utc(value)) : '';
}

/**
 * Range field text: "dv., 25 de des. – dg., 27 de des. 2026" (the year once when both days share it,
 * on both sides otherwise). A one-day range, or a start with no valid end, shows just the start;
 * no valid start shows nothing.
 */
export function formatRange(from: string, to: string, lang: Lang): string {
  if (!isValidDay(from)) return '';
  if (!isValidDay(to) || to === from) return formatDay(from, lang);
  const start = from.slice(0, 4) === to.slice(0, 4) ? formatters.shortNoYear[lang].format(utc(from)) : formatDay(from, lang);
  return `${start} – ${formatDay(to, lang)}`;
}

/** Full date for screen readers: "diumenge, 20 de desembre del 2026". */
export function dayLabel(value: string, lang: Lang): string {
  return formatters.long[lang].format(utc(value));
}

/** "Març del 2027" / "Marzo de 2027". */
export function monthTitle(year: number, month0: number, lang: Lang): string {
  const s = formatters.month[lang].format(new Date(Date.UTC(year, month0, 1)));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** «maig» / «mayo»: a month on its own, for the calendar's month list. */
export function monthName(month0: number, lang: Lang): string {
  return formatters.monthName[lang].format(new Date(Date.UTC(2000, month0, 1)));
}

export function clampDay(value: string, min?: string, max?: string): string {
  if (min && value < min) return min;
  if (max && value > max) return max;
  return value;
}

export type CalendarKeyResult = { focus: string } | { select: string } | { close: true } | null;

/** What a key press does in the month grid (WAI-ARIA date picker pattern). Monday-first weeks. */
export function calendarKey(focused: string, key: string, min?: string, max?: string): CalendarKeyResult {
  const move = (to: string) => ({ focus: clampDay(to, min, max) });
  const weekday = (utc(focused).getUTCDay() + 6) % 7; // Monday = 0
  switch (key) {
    case 'ArrowRight':
      return move(addDays(focused, 1));
    case 'ArrowLeft':
      return move(addDays(focused, -1));
    case 'ArrowDown':
      return move(addDays(focused, 7));
    case 'ArrowUp':
      return move(addDays(focused, -7));
    case 'Home':
      return move(addDays(focused, -weekday));
    case 'End':
      return move(addDays(focused, 6 - weekday));
    case 'PageDown':
      return move(addMonths(focused, 1));
    case 'PageUp':
      return move(addMonths(focused, -1));
    case 'Enter':
    case ' ':
      return { select: focused };
    case 'Escape':
      return { close: true };
    default:
      return null;
  }
}
