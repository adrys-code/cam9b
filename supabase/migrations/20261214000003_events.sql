-- Phase 2: events, participants, WhatsApp links, outing reports, storage.

create type public.event_type as enum ('meeting', 'official_outing', 'private_outing', 'event');
create type public.participant_status as enum ('pending', 'accepted', 'rejected', 'going', 'not_going');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  type public.event_type not null,
  title text not null check (btrim(title) <> ''),
  description text not null default '',
  cover_path text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text not null default '',
  destination text not null default '',
  meeting_point text not null default '',
  gear text not null default '',
  difficulty text not null default '',
  max_places int check (max_places > 0),
  discipline text check (discipline in ('hiking', 'trail', 'climbing', 'ski', 'other')),
  is_public boolean not null default false,
  minutes_text text,
  minutes_path text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_starts_at on public.events (starts_at);

-- Official outings are always public, private outings always private.
create function public.events_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.type = 'official_outing' then
    new.is_public := true;
  elsif new.type = 'private_outing' then
    new.is_public := false;
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger events_before_write
  before insert or update on public.events
  for each row execute function public.events_before_write();

create table public.event_links (
  event_id uuid primary key references public.events (id) on delete cascade,
  whatsapp_url text not null check (whatsapp_url like 'https://chat.whatsapp.com/%')
);

create table public.event_participants (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.participant_status not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (event_id, user_id)
);
create index event_participants_user on public.event_participants (user_id);

create table public.outing_reports (
  event_id uuid primary key references public.events (id) on delete cascade,
  body text not null default '',
  -- Shown as links on a public page: only http(s), never javascript: or other schemes.
  wikiloc_url text check (wikiloc_url ~* '^https?://'),
  album_url text check (album_url ~* '^https?://'),
  photos text[] not null default '{}' check (cardinality(photos) <= 6),
  attendee_ids uuid[] not null default '{}',
  guests text not null default '',
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create function public.outing_reports_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger outing_reports_before_write
  before insert or update on public.outing_reports
  for each row execute function public.outing_reports_before_write();

-- Helpers (security definer: they read events/participants regardless of RLS).
create function public.can_see_event(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
     where e.id = p_event
       and (e.is_public or public.is_member() or e.created_by = auth.uid())
  )
$$;

create function public.is_event_organizer(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.events e where e.id = p_event and e.created_by = auth.uid()
  )
$$;

create function public.is_accepted_participant(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_participants p
     where p.event_id = p_event and p.user_id = auth.uid() and p.status = 'accepted'
  )
$$;

-- RLS: events.
alter table public.events enable row level security;
create policy "events: read visible" on public.events
  for select to anon, authenticated
  using (is_public or public.is_member() or created_by = auth.uid());
create policy "events: members create own" on public.events
  for insert to authenticated
  with check (public.is_member() and created_by = auth.uid());
create policy "events: organizer or admin update" on public.events
  for update to authenticated
  using (created_by = auth.uid() or public.is_admin())
  with check (created_by = auth.uid() or public.is_admin());
create policy "events: organizer or admin delete" on public.events
  for delete to authenticated
  using (created_by = auth.uid() or public.is_admin());

revoke all on public.events from anon, authenticated;
-- Minutes are members-only even when the meeting is public: not readable directly, see event_minutes().
grant select (id, type, title, description, cover_path, starts_at, ends_at, location, destination,
  meeting_point, gear, difficulty, max_places, discipline, is_public, created_by, created_at, updated_at)
  on public.events to anon, authenticated;
grant insert, delete on public.events to authenticated;
grant update (type, title, description, cover_path, starts_at, ends_at, location, destination,
  meeting_point, gear, difficulty, max_places, discipline, is_public, minutes_text, minutes_path, updated_at)
  on public.events to authenticated;

-- RLS: WhatsApp links (only organizer/admin and accepted participants).
alter table public.event_links enable row level security;
create policy "links: organizer or accepted read" on public.event_links
  for select to authenticated
  using (public.is_event_organizer(event_id) or public.is_accepted_participant(event_id));
create policy "links: organizer insert" on public.event_links
  for insert to authenticated with check (public.is_event_organizer(event_id));
create policy "links: organizer update" on public.event_links
  for update to authenticated
  using (public.is_event_organizer(event_id)) with check (public.is_event_organizer(event_id));
create policy "links: organizer delete" on public.event_links
  for delete to authenticated using (public.is_event_organizer(event_id));

revoke all on public.event_links from anon, authenticated;
-- anon gets the grant but no policy: it reads zero rows instead of an error.
grant select on public.event_links to anon, authenticated;
grant insert, update, delete on public.event_links to authenticated;

-- RLS: participants (writes only through the functions below).
alter table public.event_participants enable row level security;
create policy "participants: own or organizer read" on public.event_participants
  for select to authenticated
  using (user_id = auth.uid() or public.is_event_organizer(event_id));

revoke all on public.event_participants from anon, authenticated;
grant select on public.event_participants to authenticated;

-- RLS: outing reports.
alter table public.outing_reports enable row level security;
create policy "reports: read when event visible" on public.outing_reports
  for select to anon, authenticated using (public.can_see_event(event_id));
create policy "reports: organizer insert" on public.outing_reports
  for insert to authenticated with check (public.is_event_organizer(event_id));
create policy "reports: organizer update" on public.outing_reports
  for update to authenticated
  using (public.is_event_organizer(event_id)) with check (public.is_event_organizer(event_id));

revoke all on public.outing_reports from anon, authenticated;
-- Who went (attendee_ids, guests) is members-only: not readable directly, see report_private().
grant select (event_id, body, wikiloc_url, album_url, photos, updated_at)
  on public.outing_reports to anon, authenticated;
-- No direct writes: an upsert needs SELECT on the private columns. Organizers write through
-- save_report() below.

-- Participation RPCs.
create function public.join_outing(p_event uuid) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  s public.participant_status;
begin
  select * into e from public.events where id = p_event;
  if auth.uid() is null or e.id is null
     or e.type not in ('official_outing', 'private_outing')
     or (e.type = 'private_outing' and not public.is_member()) then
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

create function public.rsvp(p_event uuid, p_going boolean) returns public.participant_status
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

-- Email notice log, written only by the server (leave_event and the notify-event function with the
-- service role). A "left" email needs a pending row from a real leave; other kinds are rate limited.
create table public.event_notices (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('signup', 'accepted', 'rejected', 'left')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (event_id, user_id, kind)
);
alter table public.event_notices enable row level security;
revoke all on public.event_notices from anon, authenticated;

create function public.leave_event(p_event uuid) returns public.participant_status
language plpgsql security definer set search_path = '' as $$
declare s public.participant_status;
begin
  delete from public.event_participants
   where event_id = p_event and user_id = auth.uid()
  returning status into s;
  if s is not null then
    insert into public.event_notices (event_id, user_id, kind)
    values (p_event, auth.uid(), 'left')
    on conflict (event_id, user_id, kind) do update set created_at = now(), sent_at = null;
  end if;
  return s;
end;
$$;

create function public.decide_participant(p_event uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_event_organizer(p_event)
     or not exists (select 1 from public.events
                     where id = p_event and type in ('official_outing', 'private_outing')) then
    raise exception 'not allowed';
  end if;
  update public.event_participants
     set status = case when p_accept then 'accepted' else 'rejected' end::public.participant_status,
         decided_at = now()
   where event_id = p_event and user_id = p_user;
  if not found then raise exception 'participant not found'; end if;
end;
$$;

create function public.event_participant_list(p_event uuid)
returns table (user_id uuid, full_name text, avatar_path text, is_member boolean, is_federated boolean,
               status public.participant_status, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id, pr.full_name, pr.avatar_path, pr.role in ('member', 'admin'), pr.is_federated,
         p.status, p.created_at
    from public.event_participants p
    join public.profiles pr on pr.id = p.user_id
   where p.event_id = p_event
     and (public.is_event_organizer(p_event)
          or (public.is_member() and p.status in ('accepted', 'going')))
   order by p.created_at, p.user_id
$$;

create function public.event_counts(p_event uuid)
returns table (accepted int, pending int, going int)
language sql stable security definer set search_path = '' as $$
  select c.accepted, c.pending, c.going
    from (select count(*) filter (where p.status = 'accepted')::int as accepted,
                 count(*) filter (where p.status = 'pending')::int as pending,
                 count(*) filter (where p.status = 'going')::int as going
            from public.event_participants p
           where p.event_id = p_event) c
   where public.can_see_event(p_event)
$$;

create function public.report_attendees(p_event uuid)
returns table (user_id uuid, full_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.full_name, pr.avatar_path
    from public.outing_reports r
    cross join lateral unnest(r.attendee_ids) with ordinality as a(uid, ord)
    join public.profiles pr on pr.id = a.uid
   where r.event_id = p_event and public.is_member()
   order by a.ord
$$;

-- Meeting minutes: one row for members (and the organizer) who can see the event, none otherwise.
create function public.event_minutes(p_event uuid)
returns table (minutes_text text, minutes_path text)
language sql stable security definer set search_path = '' as $$
  select e.minutes_text, e.minutes_path
    from public.events e
   where e.id = p_event
     and (public.is_member() or public.is_event_organizer(p_event))
$$;

-- Creates or replaces a report; organizer (creator or admin) only. Blank links become null.
create function public.save_report(
  p_event uuid, p_body text, p_wikiloc_url text, p_album_url text,
  p_photos text[], p_attendee_ids uuid[], p_guests text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_event_organizer(p_event) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.outing_reports (event_id, body, wikiloc_url, album_url, photos, attendee_ids, guests)
  values (p_event, coalesce(trim(p_body), ''), nullif(trim(p_wikiloc_url), ''), nullif(trim(p_album_url), ''),
          coalesce(p_photos, '{}'), coalesce(p_attendee_ids, '{}'), coalesce(trim(p_guests), ''))
  on conflict (event_id) do update set
    body = excluded.body, wikiloc_url = excluded.wikiloc_url, album_url = excluded.album_url,
    photos = excluded.photos, attendee_ids = excluded.attendee_ids, guests = excluded.guests;
end;
$$;

-- The members-only part of a report: members and the organizer get one row, anyone else none.
create function public.report_private(p_event uuid)
returns table (attendee_ids uuid[], guests text)
language sql stable security definer set search_path = '' as $$
  select r.attendee_ids, r.guests
    from public.outing_reports r
   where r.event_id = p_event
     and (public.is_member() or public.is_event_organizer(p_event))
$$;

revoke execute on function
  public.can_see_event(uuid), public.is_event_organizer(uuid), public.is_accepted_participant(uuid),
  public.join_outing(uuid), public.rsvp(uuid, boolean), public.leave_event(uuid),
  public.decide_participant(uuid, uuid, boolean), public.event_participant_list(uuid),
  public.event_counts(uuid), public.report_attendees(uuid), public.report_private(uuid),
  public.save_report(uuid, text, text, text, text[], uuid[], text), public.event_minutes(uuid)
  from public, anon;
grant execute on function
  public.can_see_event(uuid), public.is_event_organizer(uuid), public.is_accepted_participant(uuid),
  public.join_outing(uuid), public.rsvp(uuid, boolean), public.leave_event(uuid),
  public.decide_participant(uuid, uuid, boolean), public.event_participant_list(uuid),
  public.event_counts(uuid), public.report_attendees(uuid), public.report_private(uuid),
  public.save_report(uuid, text, text, text, text[], uuid[], text), public.event_minutes(uuid)
  to authenticated;
-- anon: visibility check (used by the reports policy), counts, and attendees (returns no rows).
grant execute on function public.can_see_event(uuid), public.event_counts(uuid), public.report_attendees(uuid),
  public.report_private(uuid), public.event_minutes(uuid)
  to anon;

-- Storage: covers and report photos are public; minutes are readable by members only.
-- Members write only under their own folder (<auth.uid()>/...).
insert into storage.buckets (id, name, public) values
  ('event-covers', 'event-covers', true),
  ('report-photos', 'report-photos', true),
  ('minutes', 'minutes', false)
  on conflict (id) do nothing;

do $$
declare b text;
begin
  foreach b in array array['event-covers', 'report-photos', 'minutes'] loop
    execute format(
      'create policy %I on storage.objects for insert to authenticated with check (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text and public.is_member())',
      b || ': write own folder', b);
    execute format(
      'create policy %I on storage.objects for update to authenticated using (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text and public.is_member())',
      b || ': update own folder', b);
    execute format(
      'create policy %I on storage.objects for delete to authenticated using (bucket_id = %L and (storage.foldername(name))[1] = auth.uid()::text)',
      b || ': delete own folder', b);
  end loop;
end;
$$;

create policy "event-covers: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "report-photos: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'report-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "minutes: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'minutes' and public.is_member());
