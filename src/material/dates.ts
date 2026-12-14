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

/** Today in Madrid (YYYY-MM-DD), or null while pre-rendering / hydrating. */
export function useMadridToday(): string | null {
  const now = useNow();
  return now === null ? null : utcToMadridParts(new Date(now).toISOString()).date;
}
