import type { Database } from '@/lib/database.types';

type PublicSchema = Database['public'];

export type EventType = PublicSchema['Enums']['event_type'];
export type ParticipantStatus = PublicSchema['Enums']['participant_status'];
/** announced_at is server-only (no select grant): the app never reads it. */
export type EventRow = Omit<PublicSchema['Tables']['events']['Row'], 'announced_at'>;
export type Participant = PublicSchema['Functions']['event_participant_list']['Returns'][number];
/** The "Organitza" card: event_organizer(). */
export type Organizer = { full_name: string; avatar_path: string | null };
export type EventCounts = { accepted: number; pending: number; going: number };

export const OUTING_TYPES: EventType[] = ['official_outing', 'private_outing'];

export function isOuting(t: EventType): boolean {
  return OUTING_TYPES.includes(t);
}

/** Outings and club events can have a crònica; meetings never (they are internal and have minutes). */
export function canHaveReport(t: EventType): boolean {
  return isOuting(t) || t === 'event';
}
