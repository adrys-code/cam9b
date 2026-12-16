-- Owner decision: answering a meeting or a club event notifies the organizer, like signing up to or
-- leaving an outing. rsvp records a pending notice only on a real change of answer: "going" when
-- someone says they will come, "not_going" when someone who was coming no longer is (a first "not
-- going" is no news). notify-event sends only a pending notice, once, so pressing the button again
-- sends nothing.
alter table public.event_notices drop constraint event_notices_kind_check;
alter table public.event_notices add constraint event_notices_kind_check
  check (kind in ('signup', 'accepted', 'rejected', 'left', 'going', 'not_going'));

-- Same rules as 20261231000003_public_meetings.sql, plus the notice.
create or replace function public.rsvp(p_event uuid, p_going boolean) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  s public.participant_status := case when p_going then 'going' else 'not_going' end;
  old public.participant_status;
begin
  select * into e from public.events where id = p_event;
  if auth.uid() is null or e.id is null
     or e.type not in ('meeting', 'event')
     or not (public.is_member() or e.is_public) then
    raise exception 'not allowed';
  end if;
  select status into old from public.event_participants where event_id = p_event and user_id = auth.uid();
  insert into public.event_participants (event_id, user_id, status)
  values (p_event, auth.uid(), s)
  on conflict (event_id, user_id) do update set status = excluded.status;
  if old is distinct from s and (s = 'going' or old = 'going') then
    insert into public.event_notices (event_id, user_id, kind)
    values (p_event, auth.uid(), s::text)
    on conflict (event_id, user_id, kind) do update set created_at = now(), sent_at = null;
  end if;
  return s;
end;
$$;
