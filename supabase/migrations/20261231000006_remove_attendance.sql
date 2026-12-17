-- Owner decision: attendance is handled in WhatsApp, not in the app. Everything that served it goes:
-- sign-ups to outings, "Hi aniré" / "No hi aniré" answers, organizer decisions, leaves, the places
-- limit and the attendance notices (sent by the retired notify-event function), with their data.
-- The crònica's own "who went" (outing_reports.attendee_ids, guests) is not attendance and stays.

-- 1. The WhatsApp group link: it was readable by accepted participants, who no longer exist. For now
--    only the organizer and admins read it. The owner may still choose "all members" or removing the
--    link: change the one line in can_read_event_link (e.g. add "or public.is_member()").
create function public.can_read_event_link(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_event_organizer(p_event)
$$;
revoke execute on function public.can_read_event_link(uuid) from public, anon;
grant execute on function public.can_read_event_link(uuid) to authenticated;

drop policy "links: organizer or accepted read" on public.event_links;
create policy "links: who may read" on public.event_links
  for select to authenticated using (public.can_read_event_link(event_id));

-- 2. The attendance functions (sign up, answer, leave, decide, lists and counts) and their helper.
drop function public.join_outing(uuid);
drop function public.rsvp(uuid, boolean);
drop function public.leave_event(uuid);
drop function public.decide_participant(uuid, uuid, boolean);
drop function public.event_participant_list(uuid);
drop function public.event_counts(uuid);
drop function public.is_accepted_participant(uuid);

-- 3. The data, then the tables and the status type.
delete from public.event_notices;
delete from public.event_participants;
drop table public.event_notices;
drop table public.event_participants;
drop type public.participant_status;

-- 4. The places limit (its check constraint and column grants go with it).
alter table public.events drop column max_places;
