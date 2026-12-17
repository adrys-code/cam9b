-- One optional photo per event, shown in the page body under the description (the cover stays the
-- hero). events.photo_path points at <event_id>/<file>.jpg in the private `event-photos` bucket.
-- Same rules as the GPX tracks: whoever can see the event reads it (through a signed URL, so a
-- members-only event's photo never leaks), and only whoever can edit the event (its organizer or
-- an admin, as "events: organizer or admin update") writes it.

alter table public.events
  add column photo_path text,
  -- Always a file of this event's own folder.
  add constraint events_photo_path check (
    photo_path is null or (
      photo_path ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+\.jpg$'
      and split_part(photo_path, '/', 1) = id::text
    )
  );

-- Read with the event by everyone who sees it; set by organizers and admins (RLS) like the cover.
grant select (photo_path) on public.events to anon, authenticated;
grant update (photo_path) on public.events to authenticated;

-- Private bucket, 5 MB, JPEG only (the app compresses every photo to JPEG before uploading).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('event-photos', 'event-photos', false, 5242880, array['image/jpeg'])
  on conflict (id) do nothing;

-- The first folder must be an event id and the file a .jpg; anything else is refused before the cast.
create function public.event_photo_event_id(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when p_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+\.jpg$'
      then split_part(p_name, '/', 1)::uuid
  end
$$;

create policy "event-photos: read visible event" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'event-photos' and public.can_see_event(public.event_photo_event_id(name)));
create policy "event-photos: organizer insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'event-photos' and public.event_photo_event_id(name) is not null
    and public.is_event_organizer(public.event_photo_event_id(name)));
create policy "event-photos: organizer update" on storage.objects
  for update to authenticated
  using (bucket_id = 'event-photos' and public.is_event_organizer(public.event_photo_event_id(name)))
  with check (bucket_id = 'event-photos' and public.event_photo_event_id(name) is not null
    and public.is_event_organizer(public.event_photo_event_id(name)));
create policy "event-photos: organizer delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'event-photos' and public.is_event_organizer(public.event_photo_event_id(name)));

grant execute on function public.event_photo_event_id(text) to anon, authenticated;
