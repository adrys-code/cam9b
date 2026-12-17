-- Owner decision: attendance is handled in WhatsApp, not in the app. No more sign-ups to outings,
-- "Hi aniré" / "No hi aniré" answers, organizer decisions or leaves, and so no more attendance
-- notices (event_notices rows written by rsvp and leave_event, sent by the retired notify-event).
-- The app no longer calls these functions; revoking them also stops older app builds still
-- installed on phones from recording answers or queueing notices.
-- Nothing is dropped: event_participants, event_notices and the functions stay, with their data.
-- event_participant_list and event_counts stay callable (read-only; the crònica editor still
-- offers past participants as "Hi van anar").
revoke execute on function
  public.join_outing(uuid),
  public.rsvp(uuid, boolean),
  public.leave_event(uuid),
  public.decide_participant(uuid, uuid, boolean)
from public, anon, authenticated;
