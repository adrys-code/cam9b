import { coverUrl } from '@/events/api';
import { focusFor } from '@/events/coverFocus';
import { utcToMadridParts } from '@/events/dates';
import type { EventRow } from '@/events/types';

import type { ReportSummary } from './api';
import { reportHref } from './routes';

/** A card of the /sortides archive: an outing with its crònica, or one still without (it links to the outing). */
export type ArchiveItem = ReportSummary & { href: string; hasReport: boolean };

type PastOuting = Pick<EventRow, 'id' | 'title' | 'starts_at' | 'type' | 'discipline' | 'cover_path' | 'cover_focus'>;

/** Every past outing, newest first: the crònica's card when there is one, else the outing's. */
export function buildArchive(reports: ReportSummary[], past: PastOuting[]): ArchiveItem[] {
  const withReport = new Set(reports.map((r) => r.eventId));
  const items: ArchiveItem[] = [
    ...reports.map((r) => ({ ...r, href: reportHref(r.eventId, r.type), hasReport: true })),
    ...past
      .filter((e) => !withReport.has(e.id))
      .map((e) => ({
        eventId: e.id,
        title: e.title,
        startsAt: e.starts_at,
        cover: coverUrl(e.cover_path),
        coverFocus: focusFor(e.cover_focus, e.cover_path),
        type: e.type,
        discipline: e.discipline ?? null,
        photoCount: 0,
        excerpt: '',
        href: `/events/${e.id}`,
        hasReport: false,
      })),
  ];
  return items.sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

/** The year (Madrid time) an outing happened. */
export const yearOf = (iso: string) => utcToMadridParts(iso).date.slice(0, 4);

/** Consecutive groups by year, keeping the input order (newest first). */
export function groupByYear<T extends { startsAt: string }>(items: T[]): { year: string; items: T[] }[] {
  const groups: { year: string; items: T[] }[] = [];
  for (const item of items) {
    const year = yearOf(item.startsAt);
    const last = groups[groups.length - 1];
    if (last && last.year === year) last.items.push(item);
    else groups.push({ year, items: [item] });
  }
  return groups;
}
