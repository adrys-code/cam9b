-- When a meeting's minutes (text or file) last changed, for the admin "Reunions" list and the
-- "Acta actualitzada el …" line on the meeting page.
alter table public.events add column minutes_updated_at timestamptz;

-- Set by the database only: now() whenever minutes_text or minutes_path changes (direct text
-- update or set_minutes_path()), otherwise kept as it was, so it cannot be written by hand.
create function public.events_minutes_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.minutes_updated_at := case when new.minutes_text is not null or new.minutes_path is not null then now() end;
  elsif new.minutes_text is distinct from old.minutes_text or new.minutes_path is distinct from old.minutes_path then
    new.minutes_updated_at := now();
  else
    new.minutes_updated_at := old.minutes_updated_at;
  end if;
  return new;
end;
$$;

create trigger events_minutes_updated_at
  before insert or update on public.events
  for each row execute function public.events_minutes_updated_at();

-- Meetings that already have minutes: their last edit is the best date we have.
update public.events set minutes_updated_at = updated_at
 where minutes_text is not null or minutes_path is not null;

-- Column grants: like the minutes themselves (members-only, not readable directly), no select for
-- anon/authenticated and no update for anyone; members read it through event_minutes().
drop function public.event_minutes(uuid);
create function public.event_minutes(p_event uuid)
returns table (minutes_text text, minutes_path text, minutes_updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.minutes_text, e.minutes_path, e.minutes_updated_at
    from public.events e
   where e.id = p_event
     and (public.is_member() or public.is_event_organizer(p_event))
$$;
revoke execute on function public.event_minutes(uuid) from public;
grant execute on function public.event_minutes(uuid) to anon, authenticated;

-- Admin "Reunions": every meeting (public or not), newest first, with its minutes. Admins only.
create function public.admin_meetings()
returns table (id uuid, title text, starts_at timestamptz, is_public boolean,
  minutes_text text, minutes_path text, minutes_updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select e.id, e.title, e.starts_at, e.is_public, e.minutes_text, e.minutes_path, e.minutes_updated_at
      from public.events e
     where e.type = 'meeting'
     order by e.starts_at desc;
end;
$$;
revoke execute on function public.admin_meetings() from public, anon;
grant execute on function public.admin_meetings() to authenticated;
