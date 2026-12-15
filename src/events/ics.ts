import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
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

/**
 * Web: downloads the file. Phone: writes it to the cache and opens it with the calendar app (an
 * Android ACTION_VIEW / iOS Quick Look), or the share sheet when no app takes calendar files.
 */
export async function downloadIcs(content: string, fileName: string): Promise<void> {
  if (Platform.OS !== 'web') return openIcsNative(content, fileName);
  if (typeof document === 'undefined') return;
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

const ICS_MIME = 'text/calendar';

async function openIcsNative(content: string, fileName: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  await file.write(content);
  try {
    if (await file.canPreview({ mimeType: ICS_MIME })) {
      await file.preview({ mimeType: ICS_MIME });
      return;
    }
  } catch {
    // No calendar app took it: offer the share sheet instead.
  }
  await shareAsync(file.uri, { mimeType: ICS_MIME, UTI: 'com.apple.ical.ics', dialogTitle: fileName });
}
