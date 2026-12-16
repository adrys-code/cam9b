// Decides whether notify-event may send an email, from the event_notices row for
// (event, person, kind). "left" needs a pending row written by leave_event (a real leave), and
// "going" / "not_going" one written by rsvp (a real change of answer);
// every kind is sent at most once per window, so the function can't be used to spam inboxes.
export type NoticeKind = 'signup' | 'accepted' | 'rejected' | 'left' | 'going' | 'not_going';

/** Kinds sent only for a pending row the database wrote on a real change. */
const PENDING_KINDS: NoticeKind[] = ['left', 'going', 'not_going'];
export type NoticeRow = { created_at: string; sent_at: string | null } | null;
export type NoticeDecision = 'send' | 'skip' | 'forbidden';

const HOUR = 60 * 60_000;
const LEFT_PENDING_MAX_AGE = 24 * HOUR;

export function noticeDecision(kind: NoticeKind, row: NoticeRow, now: Date): NoticeDecision {
  if (PENDING_KINDS.includes(kind)) {
    if (!row) return 'forbidden';
    if (row.sent_at) return 'skip';
    return now.getTime() - Date.parse(row.created_at) > LEFT_PENDING_MAX_AGE ? 'skip' : 'send';
  }
  if (row?.sent_at && now.getTime() - Date.parse(row.sent_at) < HOUR) return 'skip';
  return 'send';
}
