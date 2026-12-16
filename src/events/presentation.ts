import type { TFunction } from 'i18next';

import type { ChipKind } from '@/ui/Chip';
import type { Stat } from '@/ui/StatsStrip';

import { dayParts, durationHours } from './dates';
import { isOuting, type EventRow, type EventType } from './types';

type T = TFunction;

/** Chip colour by type: sortida ink, esdeveniment mustard, reunió outline (docs/DESIGN.md). */
export function chipKindFor(type: EventType): ChipKind {
  if (isOuting(type)) return 'ink';
  if (type === 'event') return 'mustard';
  return 'outline';
}

/** Catalan/Spanish number: "1.100", "12,5" (fixed, so static HTML and tests don't depend on Intl data). */
function num(n: number): string {
  const [int, dec] = String(Math.abs(n)).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}${grouped}${dec ? `,${dec}` : ''}`;
}

export const formatKm = (km: number) => `${num(km)} km`;
export const formatGain = (m: number) => `+${num(m)} m`;

/**
 * The stats strip of an outing (design: Data, Dificultat, Distància, Desnivell, Durada), from the
 * fields we have: no "—" placeholders. Durada is the organizer's text, else the start/end length.
 */
export function outingStats(e: EventRow, lang: 'ca' | 'es', t: T): Stat[] {
  const d = dayParts(e.starts_at, lang);
  const stats: Stat[] = [{ label: t('events.stats.date'), value: `${d.day} ${d.month}` }];
  if (e.difficulty) stats.push({ label: t('events.stats.difficulty'), value: t(`events.difficulty.${e.difficulty}`, { defaultValue: e.difficulty }) });
  if (e.distance_km != null) stats.push({ label: t('events.stats.distance'), value: formatKm(e.distance_km) });
  if (e.elevation_gain_m != null) stats.push({ label: t('events.stats.elevation'), value: formatGain(e.elevation_gain_m) });
  const duration = e.duration_text?.trim() || durationHours(e.starts_at, e.ends_at);
  if (duration) stats.push({ label: t('events.stats.duration'), value: duration });
  return stats;
}

/** "14 km · +950 m" for list rows and cards; '' when the outing has neither (or is not an outing). */
export function outingMeta(e: Pick<EventRow, 'type' | 'distance_km' | 'elevation_gain_m'>): string {
  if (!isOuting(e.type)) return '';
  return [e.distance_km != null ? formatKm(e.distance_km) : '', e.elevation_gain_m != null ? formatGain(e.elevation_gain_m) : '']
    .filter(Boolean)
    .join(' · ');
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
export function placesInfo(max: number | null | undefined, accepted: number): { max: number; taken: number; free: number; full: boolean; pct: number } | null {
  if (max == null || max <= 0) return null;
  const free = Math.max(0, max - accepted);
  return { max, taken: accepted, free, full: free === 0, pct: Math.min(100, Math.round((accepted / max) * 100)) };
}

/**
 * "Què cal portar": the gear text as a checklist, one item per non-empty line. An older
 * single-line list ("Crampons, piolet; casc") is still split on commas and semicolons.
 */
export function gearItems(gear: string): string[] {
  const lines = gear
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length !== 1) return lines;
  return lines[0]
    .split(/[,;]+/)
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

/**
 * A price as typed in the form (free text): a bare amount ("5", "12,5") reads in euros ("5 €",
 * "12,50 €") and 0 as free; anything else ("5 €", "Gratuït", "10 € + bus") stays as typed.
 */
export function formatPrice(value: string, t: T): string {
  const v = value.trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(v)) return v;
  const n = Number(v.replace(',', '.'));
  if (n === 0) return t('events.page.free');
  return `${Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')} €`;
}
