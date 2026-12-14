-- Review fixes for participation (20261214000003_events.sql is deployed: replace, don't edit).
--  * rsvp: only members attend meetings, public or not. Public visibility lets anyone signed in
--    RSVP only to a type 'event'.
--  * leave_event: a rejected participant keeps the rejected row, so leave + join_outing cannot
--    turn a rejection back into a pending request (join_outing returns the existing status).

create or replace function public.rsvp(p_event uuid, p_going boolean) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  s public.participant_status := case when p_going then 'going' else 'not_going' end;
begin
  select * into e from public.events where id = p_event;
  if auth.uid() is null or e.id is null
     or e.type not in ('meeting', 'event')
     or not (public.is_member() or (e.type = 'event' and e.is_public)) then
    raise exception 'not allowed';
  end if;
  insert into public.event_participants (event_id, user_id, status)
  values (p_event, auth.uid(), s)
  on conflict (event_id, user_id) do update set status = excluded.status;
  return s;
end;
$$;

create or replace function public.leave_event(p_event uuid) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare s public.participant_status;
begin
  -- One statement, so a rejection landing concurrently can't be deleted.
  delete from public.event_participants
   where event_id = p_event and user_id = auth.uid() and status <> 'rejected'
  returning status into s;
  if s is null then
    -- Nothing left: either never joined (null) or rejected (kept).
    select status into s from public.event_participants
     where event_id = p_event and user_id = auth.uid();
  else
    insert into public.event_notices (event_id, user_id, kind)
    values (p_event, auth.uid(), 'left')
    on conflict (event_id, user_id, kind) do update set created_at = now(), sent_at = null;
  end if;
  return s;
end;
$$;

-- create or replace keeps the grants; restated so this file stands on its own.
revoke execute on function public.rsvp(uuid, boolean), public.leave_event(uuid) from public, anon;
grant execute on function public.rsvp(uuid, boolean), public.leave_event(uuid) to authenticated;
