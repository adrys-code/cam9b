// Pure module (no Deno/Node APIs) so it runs in the Edge Functions and in Jest.
// notify-gear: only the owner of a reservation may trigger its notices (reserved, returned, incident), and each one goes out once
// (the function then claims it atomically with an update ... where notified_*_at is null).
// gear-overdue: "overdue" is judged on the Madrid date, and a reservation is reminded at most every 20 h.
export type GearNoticeKind = 'reserved' | 'incident' | 'returned';
export type GearNoticeRow = {
  user_id: string;
  status?: string;
  incident: string | null;
  notified_reserved_at: string | null;
  notified_incident_at: string | null;
  notified_returned_at?: string | null;
} | null;
export type GearNoticeDecision = 'send' | 'skip' | 'forbidden';

export function gearNoticeDecision(kind: GearNoticeKind, row: GearNoticeRow, callerId: string): GearNoticeDecision {
  if (!row || row.user_id !== callerId) return 'forbidden';
  if (kind === 'reserved') return row.notified_reserved_at ? 'skip' : 'send';
  // A plain return (an incident has its own notice): only once it is really returned.
  if (kind === 'returned') return row.status === 'returned' && !row.notified_returned_at ? 'send' : 'skip';
  if (!row.incident?.trim()) return 'skip';
  return row.notified_incident_at ? 'skip' : 'send';
}

const REMIND_EVERY_MS = 20 * 60 * 60_000;

/** Today's date in Madrid as YYYY-MM-DD. */
export function madridToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Reservations last reminded before this instant (ISO) may be reminded again. */
export function reminderCutoff(now: Date): string {
  return new Date(now.getTime() - REMIND_EVERY_MS).toISOString();
}

/** Most reservations one booking notice may cover (reserve_gear_many takes up to 100 lines). */
const MAX_BOOKING_IDS = 100;

/**
 * The reservation ids a notify-gear request is about: `reservationIds` (a new booking of several
 * items, kind 'reserved' only) or the single `reservationId`; null for a malformed request.
 */
export function bookingNoticeIds(body: { reservationId?: unknown; reservationIds?: unknown; kind?: unknown }): string[] | null {
  if (body.reservationIds !== undefined) {
    const ids = body.reservationIds;
    if (body.kind !== 'reserved' || !Array.isArray(ids) || ids.length === 0 || ids.length > MAX_BOOKING_IDS) return null;
    if (!ids.every((id): id is string => typeof id === 'string' && id.length > 0)) return null;
    return [...new Set(ids)];
  }
  return typeof body.reservationId === 'string' && body.reservationId ? [body.reservationId] : null;
}

/**
 * The 'reserved' notice of a booking: forbidden unless every id is an existing reservation of the
 * caller (so others' ids reveal nothing); otherwise the ids still to notify, in the given order.
 */
export function bookingNoticeDecision(
  ids: string[],
  rows: (NonNullable<GearNoticeRow> & { id: string })[],
  callerId: string,
): { decision: 'forbidden' } | { decision: 'skip' } | { decision: 'send'; ids: string[] } {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const decisions = ids.map((id) => gearNoticeDecision('reserved', byId.get(id) ?? null, callerId));
  if (decisions.includes('forbidden')) return { decision: 'forbidden' };
  const pending = ids.filter((_, i) => decisions[i] === 'send');
  return pending.length ? { decision: 'send', ids: pending } : { decision: 'skip' };
}
