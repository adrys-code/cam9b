-- Map pins for the event's places and the planned route (track) of an outing.
-- * location_* = "On es fa" (meetings/events); meeting_* = "Punt de trobada" and destination_* =
--   "Destinació" (outings). Each pair is both null or both set, inside the valid ranges.
-- * track_url = the planned route on Wikiloc (https only); track_path = an uploaded GPX in the
--   private `tracks` bucket, under <event_id>/. The crònica keeps its own outing_reports.wikiloc_url.

alter table public.events
  add column location_lat double precision,
  add column location_lng double precision,
  add column meeting_lat double precision,
  add column meeting_lng double precision,
  add column destination_lat double precision,
  add column destination_lng double precision,
  add column track_url text,
  add column track_path text,
  add constraint events_location_pair check ((location_lat is null) = (location_lng is null)),
  add constraint events_meeting_pair check ((meeting_lat is null) = (meeting_lng is null)),
  add constraint events_destination_pair check ((destination_lat is null) = (destination_lng is null)),
  add constraint events_location_range check (location_lat between -90 and 90 and location_lng between -180 and 180),
  add constraint events_meeting_range check (meeting_lat between -90 and 90 and meeting_lng between -180 and 180),
  add constraint events_destination_range check (destination_lat between -90 and 90 and destination_lng between -180 and 180),
  add constraint events_track_url check (track_url is null or track_url ~* '^https://([a-z0-9-]+\.)?wikiloc\.com/'),
  add constraint events_track_path check (track_path is null or track_path ~* '^[0-9a-f-]{36}/[^/]+\.gpx$');

-- Same audience as the other public columns; only the organizer/admin can update (RLS).
grant select (location_lat, location_lng, meeting_lat, meeting_lng, destination_lat, destination_lng,
  track_url, track_path)
  on public.events to anon, authenticated;
grant update (location_lat, location_lng, meeting_lat, meeting_lng, destination_lat, destination_lng,
  track_url, track_path)
  on public.events to authenticated;

-- GPX tracks: private bucket, 2 MB, read by whoever can see the event (public events: everyone),
-- written only by the event's organizer or an admin under <event_id>/<name>.gpx.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('tracks', 'tracks', false, 2097152,
   array['application/gpx+xml', 'application/xml', 'text/xml', 'application/octet-stream'])
  on conflict (id) do nothing;

-- The first folder must be an event id; anything else is refused before the uuid cast.
create function public.track_event_id(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when p_name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+\.gpx$'
      then split_part(p_name, '/', 1)::uuid
  end
$$;

create policy "tracks: read visible event" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'tracks' and public.can_see_event(public.track_event_id(name)));
create policy "tracks: organizer insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tracks' and public.is_event_organizer(public.track_event_id(name))
    and public.track_event_id(name) is not null);
create policy "tracks: organizer update" on storage.objects
  for update to authenticated
  using (bucket_id = 'tracks' and public.is_event_organizer(public.track_event_id(name)))
  with check (bucket_id = 'tracks' and public.is_event_organizer(public.track_event_id(name))
    and public.track_event_id(name) is not null);
create policy "tracks: organizer delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tracks' and public.is_event_organizer(public.track_event_id(name)));

grant execute on function public.track_event_id(text) to anon, authenticated;
