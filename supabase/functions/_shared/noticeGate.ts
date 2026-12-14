// Decides whether notify-event may send an email, from the event_notices row for
// (event, person, kind). "left" needs a pending row written by leave_event (a real leave);
// every kind is sent at most once per window, so the function can't be used to spam inboxes.
export type NoticeKind = 'signup' | 'accepted' | 'rejected' | 'left';
export type NoticeRow = { created_at: string; sent_at: string | null } | null;
export type NoticeDecision = 'send' | 'skip' | 'forbidden';

const HOUR = 60 * 60_000;
const LEFT_PENDING_MAX_AGE = 24 * HOUR;

export function noticeDecision(kind: NoticeKind, row: NoticeRow, now: Date): NoticeDecision {
  if (kind === 'left') {
    if (!row) return 'forbidden';
    if (row.sent_at) return 'skip';
    return now.getTime() - Date.parse(row.created_at) > LEFT_PENDING_MAX_AGE ? 'skip' : 'send';
  }
  if (row?.sent_at && now.getTime() - Date.parse(row.sent_at) < HOUR) return 'skip';
  return 'send';
}
