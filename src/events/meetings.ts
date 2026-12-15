// Admin "Reunions": every meeting with its minutes (admin_meetings()), grouped by year, and the
// minutes status / "Acta actualitzada el …" date shared with the meeting page.
import type { Database } from '@/lib/database.types';

import { madridYear } from './dates';

type Row = Database['public']['Functions']['admin_meetings']['Returns'][number];
export type AdminMeeting = Omit<Row, 'minutes_text' | 'minutes_path' | 'minutes_updated_at'> & {
  minutes_text: string | null;
  minutes_path: string | null;
  minutes_updated_at: string | null;
};

type Minutes = Pick<AdminMeeting, 'minutes_text' | 'minutes_path' | 'minutes_updated_at'>;

export type YearGroup = { year: number; meetings: AdminMeeting[] };

/** By Madrid year, newest year first; meetings newest first inside each year. */
export function groupByYear(meetings: AdminMeeting[]): YearGroup[] {
  const sorted = [...meetings].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const groups: YearGroup[] = [];
  for (const m of sorted) {
    const year = madridYear(new Date(m.starts_at).getTime());
    const last = groups[groups.length - 1];
    if (last?.year === year) last.meetings.push(m);
    else groups.push({ year, meetings: [m] });
  }
  return groups;
}

export function hasMinutes(m: Pick<Minutes, 'minutes_text' | 'minutes_path'>): boolean {
  return !!m.minutes_text?.trim() || !!m.minutes_path;
}

export type MinutesStatus = { kind: 'none' } | { kind: 'uploaded'; updatedAt: string | null };

export function minutesStatus(m: Minutes): MinutesStatus {
  return hasMinutes(m) ? { kind: 'uploaded', updatedAt: m.minutes_updated_at } : { kind: 'none' };
}

const formatters = {
  ca: new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', year: 'numeric' }),
  es: new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', year: 'numeric' }),
};

/** "15 des. 2026" / "15 dic 2026" (Madrid day), for "Acta actualitzada el …". */
export function minutesDate(iso: string, lang: 'ca' | 'es'): string {
  const parts = formatters[lang].formatToParts(new Date(iso));
  const v = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  // Catalan months come as "de des." / "d’abr.": keep only the month.
  const month = v('month').replace(/^(de |d['’])/, '');
  return `${v('day')} ${month} ${v('year')}`;
}
