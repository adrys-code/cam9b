import type { TFunction } from 'i18next';

import type { ChipKind } from '@/ui/Chip';
import type { Stat } from '@/ui/StatsStrip';

import { dayParts, durationHours, timeRange } from './dates';
import { isOuting, type EventRow, type EventType } from './types';

type T = TFunction;

/** Chip colour by type: sortida ink, esdeveniment mustard, reunió outline (docs/DESIGN.md). */
export function chipKindFor(type: EventType): ChipKind {
  if (isOuting(type)) return 'ink';
  if (type === 'event') return 'mustard';
  return 'outline';
}

/**
 * The stats strip of an outing, from the fields we have. The design also shows distance,
 * elevation gain and duration; we only show what the event really has (no "—" placeholders).
 */
export function outingStats(e: EventRow, lang: 'ca' | 'es', t: T): Stat[] {
  const d = dayParts(e.starts_at, lang);
  const stats: Stat[] = [
    { label: t('events.stats.date'), value: `${d.day} ${d.month}` },
    { label: t('events.stats.time'), value: timeRange(e.starts_at, e.ends_at) },
  ];
  if (e.difficulty) stats.push({ label: t('events.stats.difficulty'), value: t(`events.difficulty.${e.difficulty}`, { defaultValue: e.difficulty }) });
  const duration = durationHours(e.starts_at, e.ends_at);
  if (duration) stats.push({ label: t('events.stats.duration'), value: duration });
  if (e.discipline) stats.push({ label: t('events.stats.discipline'), value: t(`events.page.disciplines.${e.discipline}`, { defaultValue: e.discipline }) });
  return stats;
}

/**
 * The stored itinerary (jsonb) as rows. Defensive: anything that is not an array of
 * { time, text } objects with a text is skipped, so a malformed value never breaks a page.
 */
export function itineraryItems(json: unknown): { time: string; text: string }[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r: unknown) => {
    if (!r || typeof r !== 'object') return [];
    const { time, text } = r as { time?: unknown; text?: unknown };
    if (typeof text !== 'string' || !text.trim()) return [];
    return [{ time: typeof time === 'string' ? time.trim() : '', text: text.trim() }];
  });
}

/** Places left, for outings with a limit; null without one. */
export function placesInfo(max: number | null, accepted: number): { max: number; taken: number; free: number; full: boolean; pct: number } | null {
  if (max === null || max <= 0) return null;
  const free = Math.max(0, max - accepted);
  return { max, taken: accepted, free, full: free === 0, pct: Math.min(100, Math.round((accepted / max) * 100)) };
}

/** "Què cal portar": the free-text gear field as a checklist (one item per line, comma or semicolon). */
export function gearItems(gear: string): string[] {
  return gear
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Destination, else location: the "zone" line of a row. */
export function placeOf(e: Pick<EventRow, 'destination' | 'location'>): string {
  return e.destination.trim() || e.location.trim();
}

/** "Pedraforca: per la canal" → ["Pedraforca", "per la canal"]; no colon → [title, '']. */
export function splitTitle(title: string): [string, string] {
  const [a, ...b] = title.split(': ');
  return b.length ? [a, b.join(': ')] : [title, ''];
}
