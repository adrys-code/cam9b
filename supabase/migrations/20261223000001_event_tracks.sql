-- Several GPX tracks per event (uploaded one at a time from the event editor).
-- * event_tracks: one row per GPX file of the private `tracks` bucket (same bucket and path scheme
--   as events.track_path: <event_id>/<name>.gpx), with an editable name and an order.
-- * events.track_path stays for older app versions: the app now reads only event_tracks and
--   mirrors its first track into track_path when it saves.
-- * The `tracks` storage policies already let the organizer/admin write and delete any number of
--   files under <event_id>/ (20261214000017_event_places.sql); nothing to change there.

-- "pujada-pica.gpx" → "pujada-pica": the default name of a track.
create function public.track_name_of(p_path text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(p_path, '^.*/', ''), '\.gpx$', '', 'i')
$$;

create table public.event_tracks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  path text not null,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  -- A row only points at a file in its own event's folder.
  constraint event_tracks_path check (public.track_event_id(path) = event_id),
  constraint event_tracks_name check (char_length(btrim(name)) between 1 and 120),
  constraint event_tracks_unique_path unique (event_id, path)
);
create index event_tracks_event_position on public.event_tracks (event_id, position);

-- The name defaults to the file name; always stored trimmed.
create function public.event_tracks_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := coalesce(nullif(btrim(new.name), ''), public.track_name_of(new.path));
  return new;
end;
$$;
create trigger event_tracks_before_insert before insert on public.event_tracks
  for each row execute function public.event_tracks_before_insert();

alter table public.event_tracks enable row level security;
create policy "event_tracks: read when event visible" on public.event_tracks
  for select to anon, authenticated using (public.can_see_event(event_id));
create policy "event_tracks: organizer insert" on public.event_tracks
  for insert to authenticated with check (public.is_event_organizer(event_id));
create policy "event_tracks: organizer update" on public.event_tracks
  for update to authenticated
  using (public.is_event_organizer(event_id)) with check (public.is_event_organizer(event_id));
create policy "event_tracks: organizer delete" on public.event_tracks
  for delete to authenticated using (public.is_event_organizer(event_id));

revoke all on public.event_tracks from anon, authenticated;
grant select (id, event_id, path, name, position, created_at) on public.event_tracks to anon, authenticated;
grant insert (event_id, path, name, position) on public.event_tracks to authenticated;
-- A track keeps its file: only its name and order change.
grant update (name, position) on public.event_tracks to authenticated;
grant delete on public.event_tracks to authenticated;
grant execute on function public.track_name_of(text) to anon, authenticated;

-- Every legacy events.track_path becomes the event's first track (idempotent; not callable from the app).
create function public.copy_legacy_event_tracks() returns void
language sql set search_path = '' as $$
  insert into public.event_tracks (event_id, path, name, position)
  select e.id, e.track_path, public.track_name_of(e.track_path), 0
    from public.events e
   where e.track_path is not null
     and public.track_event_id(e.track_path) = e.id
  on conflict (event_id, path) do nothing;
$$;
revoke execute on function public.copy_legacy_event_tracks() from public, anon, authenticated;

select public.copy_legacy_event_tracks();
