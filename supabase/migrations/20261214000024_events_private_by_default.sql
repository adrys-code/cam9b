-- Owner decision: every new event starts private, whatever its type. An official outing is no
-- longer forced public: it keeps the creator's toggle (default false). A private outing is still
-- always members-only. Existing rows are not touched, so events already public stay public.
create or replace function public.events_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.type = 'private_outing' then
    new.is_public := false;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- An official outing may now be private: like a private outing (or a private event in rsvp),
-- only members can join it.
create or replace function public.join_outing(p_event uuid) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  s public.participant_status;
begin
  select * into e from public.events where id = p_event;
  if auth.uid() is null or e.id is null
     or e.type not in ('official_outing', 'private_outing')
     or ((e.type = 'private_outing' or not e.is_public) and not public.is_member()) then
    raise exception 'not allowed';
  end if;
  if e.starts_at <= now() then
    raise exception 'event closed';
  end if;
  insert into public.event_participants (event_id, user_id, status)
  values (p_event, auth.uid(), 'pending')
  on conflict (event_id, user_id) do nothing;
  select status into s from public.event_participants where event_id = p_event and user_id = auth.uid();
  return s;
end;
$$;
