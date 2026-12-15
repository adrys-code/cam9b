import { Linking, Platform, Share } from 'react-native';

import ca from '@/i18n/ca.json';
import es from '@/i18n/es.json';

import { reportHref } from '@/sortides/routes';

import { dayParts, formatEventDate } from './dates';
import type { EventRow, EventType } from './types';

const labels = { ca: ca.events.share, es: es.events.share };
const shareLabels = { ca: ca.share, es: es.share };

export function eventUrl(siteUrl: string, id: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/events/${id}`;
}

/** Absolute URL of a crònica: /sortides/<id> or /esdeveniments/<id>. */
export function reportUrl(siteUrl: string, id: string, type: EventType): string {
  return `${siteUrl.replace(/\/+$/, '')}${reportHref(id, type)}`;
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

const REPORT_LINE_MAX = 140;

/** The first non-empty line of a crònica, whitespace collapsed, cut at ~140 characters with "…". */
function reportLine(body: string): string {
  const first = body.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).find(Boolean) ?? '';
  return first.length > REPORT_LINE_MAX ? `${first.slice(0, REPORT_LINE_MAX - 1).trimEnd()}…` : first;
}

/** WhatsApp-style text for a crònica: bold title, date, a line of the text and its link. */
export function buildReportShareMessage(
  report: { body: string; event: Pick<EventRow, 'id' | 'title' | 'starts_at' | 'type'> },
  lang: 'ca' | 'es',
  siteUrl: string,
): string {
  const { event } = report;
  const d = dayParts(event.starts_at, lang);
  const lines = [`*${event.title.trim()}*`, `${d.day} ${d.monthName} ${d.year}`];
  const line = reportLine(report.body);
  if (line) lines.push(line);
  lines.push('', `${shareLabels[lang].readReport}: ${reportUrl(siteUrl, event.id, event.type)}`);
  return lines.join('\n');
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** What to share: `text` is the full message, link included (the app's share sheet and wa.me take only text). */
export type ShareContent = { title: string; text: string; url: string };

/** 'menu': a browser without Web Share (desktop), the caller offers WhatsApp and copy link instead. */
export type ShareOutcome = 'shared' | 'cancelled' | 'menu';

/**
 * Shares a page. In the app, the system share sheet (WhatsApp, Instagram, mail...). On the web, the
 * browser's share sheet when it has one (phones); call this first thing in the press handler, as
 * browsers only allow it during a user gesture. Closing the sheet is not an error.
 */
export async function shareLink({ title, text }: ShareContent): Promise<ShareOutcome> {
  if (Platform.OS !== 'web') {
    await Share.share({ message: text });
    return 'shared';
  }
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return 'menu';
  try {
    // The whole message, link included, and no `url` field: Android share targets (WhatsApp…) put
    // `url` at the top, leaving the message ending in "Més informació i inscripcions:". The link at
    // the end of the text still builds the preview.
    await navigator.share({ title, text });
    return 'shared';
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
    throw e;
  }
}

/** Desktop fallback: WhatsApp Web / app with the whole message. */
export function openWhatsappShare(text: string): Promise<unknown> {
  return Linking.openURL(whatsappShareUrl(text));
}

/** Copies the link on the web; false when the browser can't. */
export async function copyLink(url: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
