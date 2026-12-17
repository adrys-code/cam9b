import { utcToMadridParts } from '@/events/dates';
import { useNow } from '@/lib/useNow';

/** A real calendar day written as YYYY-MM-DD. */
export function isValidDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** YYYY-MM-DD → DD/MM/YYYY for display. */
export function formatDay(s: string): string {
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * A pickup–return range in a few characters for chips: "19–21/12" (same month), "19/12" (one
 * day), "28/12–2/1" otherwise. The year is left out: the full range is in the date field.
 */
export function formatShortRange(from: string, to: string): string {
  const [, fm, fd] = from.split('-').map(Number);
  const [, tm, td] = to.split('-').map(Number);
  if (from === to) return `${fd}/${fm}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${fd}–${td}/${tm}`;
  return `${fd}/${fm}–${td}/${tm}`;
}

/** Today in Madrid (YYYY-MM-DD), or null while pre-rendering / hydrating. */
export function useMadridToday(): string | null {
  const now = useNow();
  return now === null ? null : utcToMadridParts(new Date(now).toISOString()).date;
}

const monthFormat = { ca: new Intl.DateTimeFormat('ca', { month: 'short', timeZone: 'UTC' }), es: new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' }) };
const dayMonth = (day: string, lang: 'ca' | 'es') => {
  const [y, m, d] = day.split('-').map(Number);
  return { d, month: monthFormat[lang].format(new Date(Date.UTC(y, m - 1, d))) };
};

/** The booking bar's dates: "9–11 gen." (same month), "9 gen." (one day), "28 des. – 2 gen." otherwise. */
export function formatDockRange(from: string, to: string, lang: 'ca' | 'es'): string {
  const a = dayMonth(from, lang);
  const b = dayMonth(to, lang);
  if (from === to) return `${a.d} ${a.month}`;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${a.d}–${b.d} ${b.month}`;
  return `${a.d} ${a.month} – ${b.d} ${b.month}`;
}
