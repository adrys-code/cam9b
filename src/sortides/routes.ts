import { isOuting, type EventType } from '@/events/types';

/** Where a crònica lives: outings under /sortides, club events and meetings under /esdeveniments. */
export type ReportSection = 'sortides' | 'esdeveniments';

export const reportSection = (type: EventType): ReportSection => (isOuting(type) ? 'sortides' : 'esdeveniments');

/** The crònica page of an event: /sortides/<id> for an outing, /esdeveniments/<id> otherwise. */
export const reportHref = (id: string, type: EventType) => `/${reportSection(type)}/${id}`;

/** Its editor: /sortides/<id>/edit or /esdeveniments/<id>/edit. */
export const reportEditHref = (id: string, type: EventType) => `${reportHref(id, type)}/edit`;
