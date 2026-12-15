-- Members' calendar feed: a personal, secret iCalendar URL per member (/calendari-socis.ics?k=<token>)
-- with every event in the window (public, private outings, members-only events and meetings).
-- The token is read only through my_calendar_token() (the caller's own, members/admins only) and
-- resolved only by calendar_feed() (service_role, called by the calendar-feed-members Edge Function).
-- No regenerate on purpose (owner's decision). A token stops giving the members feed as soon as its
-- profile is no longer member/admin, and is deleted with the profile.

create table public.calendar_tokens (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

-- Nobody reads it through the API: RLS on with no policies, and no grants for anon/authenticated.
alter table public.calendar_tokens enable row level security;
revoke all on public.calendar_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_tokens to service_role;

-- The caller's token, created on first call: 32 random bytes as hex (256 bits, URL-safe).
-- null for anyone who is not a member or admin.
create function public.my_calendar_token() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  tok text;
begin
  if uid is null or not public.is_member() then
    return null;
  end if;
  insert into public.calendar_tokens (profile_id, token)
    values (uid, encode(extensions.gen_random_bytes(32), 'hex'))
    on conflict (profile_id) do nothing;
  select t.token into tok from public.calendar_tokens t where t.profile_id = uid;
  return tok;
end;
$$;
revoke all on function public.my_calendar_token() from public, anon, authenticated;
grant execute on function public.my_calendar_token() to authenticated;

-- The feed's events for a token: {"members": bool, "events": [...]}. A token whose profile is still
-- member/admin gets every event since p_since; an unknown token, null, or a former member gets the
-- public ones only (same as the public feed). Only the columns an iCalendar event needs: never
-- minutes, organizer, participants or links.
create function public.calendar_feed(p_token text, p_since timestamptz, p_limit int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  members boolean := false;
begin
  if p_token is not null then
    select coalesce(p.role in ('member', 'admin'), false) into members
      from public.calendar_tokens t
      join public.profiles p on p.id = t.profile_id
     where t.token = p_token;
    members := coalesce(members, false);
  end if;
  return jsonb_build_object(
    'members', members,
    'events', coalesce((
      select jsonb_agg(to_jsonb(ev) order by ev.starts_at)
        from (
          select e.id, e.title, e.description, e.starts_at, e.ends_at, e.location, e.destination,
                 e.meeting_point, e.updated_at
            from public.events e
           where (members or e.is_public)
             and e.starts_at >= p_since
           order by e.starts_at
           limit greatest(p_limit, 0)
        ) ev
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.calendar_feed(text, timestamptz, int) from public, anon, authenticated;
grant execute on function public.calendar_feed(text, timestamptz, int) to service_role;
