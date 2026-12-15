import { Platform } from 'react-native';

import { singleEventCalendar } from '../../supabase/functions/_shared/ical';
import type { EventRow } from './types';

type IcsEvent = Pick<EventRow, 'id' | 'title' | 'description' | 'starts_at' | 'ends_at' | 'location' | 'destination' | 'meeting_point'>;

/** An .ics file (one VEVENT) for "Apple / Outlook". Pure: pass the page URL and `now` for DTSTAMP. */
export function buildIcs(e: IcsEvent, { url, now }: { url: string; now: number }): string {
  return singleEventCalendar(e, { url, now });
}

export function icsFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'event'}.ics`;
}

/** Web only: downloads the file. Native has no download; the button is hidden there. */
export function downloadIcs(content: string, fileName: string): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
