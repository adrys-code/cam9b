import { Linking, Platform, Share } from 'react-native';

import ca from '@/i18n/ca.json';
import es from '@/i18n/es.json';

import { formatEventDate } from './dates';
import type { EventRow } from './types';

const labels = { ca: ca.events.share, es: es.events.share };

export function eventUrl(siteUrl: string, id: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/events/${id}`;
}

// Plain text for WhatsApp (*bold* is WhatsApp markup). Built outside React, so the
// labels come straight from the translation files instead of the i18n instance.
export function buildShareMessage(
  e: Pick<EventRow, 'id' | 'title' | 'starts_at' | 'ends_at' | 'destination' | 'meeting_point' | 'type'>,
  lang: 'ca' | 'es',
  siteUrl: string,
): string {
  const l = labels[lang];
  const lines = [`*${e.title.trim()}*`, formatEventDate(e.starts_at, e.ends_at, lang)];
  if (e.destination.trim()) lines.push(`${l.destination}: ${e.destination.trim()}`);
  if (e.meeting_point.trim()) lines.push(`${l.meetingPoint}: ${e.meeting_point.trim()}`);
  lines.push('', `${l.more}: ${eventUrl(siteUrl, e.id)}`);
  return lines.join('\n');
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function shareEvent(message: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Linking.openURL(whatsappShareUrl(message));
    return;
  }
  await Share.share({ message });
}
