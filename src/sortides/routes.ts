import { canHaveReport, isOuting, type EventType } from '@/events/types';

export { canHaveReport };

/** Where a crònica lives: outings under /sortides, club events under /esdeveniments. */
export type ReportSection = 'sortides' | 'esdeveniments';

export const reportSection = (type: EventType): ReportSection => (isOuting(type) ? 'sortides' : 'esdeveniments');

/**
 * The crònica page of an event: /sortides/<id> for an outing, /esdeveniments/<id> for a club
 * event. A meeting never has one (it has minutes): its event page, /events/<id>.
 */
export const reportHref = (id: string, type: EventType) => (canHaveReport(type) ? `/${reportSection(type)}/${id}` : `/events/${id}`);

/** Its editor: /sortides/<id>/edit or /esdeveniments/<id>/edit (a meeting: its event page). */
export const reportEditHref = (id: string, type: EventType) => (canHaveReport(type) ? `${reportHref(id, type)}/edit` : `/events/${id}`);

/**
 * Where any link to an event goes: a past event with a crònica opens the crònica; anything else
 * (upcoming, no crònica, a meeting) the event page. `reportIds`: the ids of the events with a
 * crònica, loaded once per screen (undefined while loading).
 */
export function eventHref(
  event: { id: string; type: EventType; starts_at: string },
  reportIds: ReadonlySet<string> | undefined,
  now: number = Date.now(),
): string {
  const past = new Date(event.starts_at).getTime() < now;
  return past && canHaveReport(event.type) && !!reportIds?.has(event.id) ? reportHref(event.id, event.type) : `/events/${event.id}`;
}
