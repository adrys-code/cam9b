-- Owner decision: a meeting can be public too, like any other club event. A public meeting is open
-- to anyone signed in (they can say whether they are going); a private one stays members-only.
-- The minutes are still members-only (event_minutes is unchanged).
create or replace function public.rsvp(p_event uuid, p_going boolean) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  s public.participant_status := case when p_going then 'going' else 'not_going' end;
begin
  select * into e from public.events where id = p_event;
  if auth.uid() is null or e.id is null
     or e.type not in ('meeting', 'event')
     or not (public.is_member() or e.is_public) then
    raise exception 'not allowed';
  end if;
  insert into public.event_participants (event_id, user_id, status)
  values (p_event, auth.uid(), s)
  on conflict (event_id, user_id) do update set status = excluded.status;
  return s;
end;
$$;
