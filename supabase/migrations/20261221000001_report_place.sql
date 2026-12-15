-- A crònica carries the place of its outing. Null = inherit the event's place (destination, else
-- the legacy location), so moving the event's destination still moves the pin of a crònica that
-- never overrode it. Set (with its pin) = the crònica's own place, which the "On hem estat" map
-- uses for a past outing that has a crònica.
alter table public.outing_reports
  add column place text,
  add column place_lat double precision,
  add column place_lng double precision,
  add constraint outing_reports_place_pair check ((place_lat is null) = (place_lng is null)),
  add constraint outing_reports_place_range check (place_lat between -90 and 90 and place_lng between -180 and 180);

-- Public like the rest of the crònica (columns are granted one by one; who went stays private).
grant select (place, place_lat, place_lng) on public.outing_reports to anon, authenticated;

-- save_report gets optional place params (null = inherit). New params on a create or replace would
-- add an overload next to the old function: drop it and create it again (same body otherwise).
drop function public.save_report(uuid, text, text, text, text[], uuid[], text);

create function public.save_report(
  p_event uuid, p_body text, p_wikiloc_url text, p_album_url text,
  p_photos text[], p_attendee_ids uuid[], p_guests text,
  p_place text default null, p_place_lat double precision default null, p_place_lng double precision default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_event_organizer(p_event) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.events e where e.id = p_event and e.type = 'meeting') then
    raise exception 'meetings have minutes, not a report' using errcode = '42501';
  end if;
  insert into public.outing_reports (event_id, body, wikiloc_url, album_url, photos, attendee_ids, guests,
                                     place, place_lat, place_lng)
  values (p_event, coalesce(trim(p_body), ''), nullif(trim(p_wikiloc_url), ''), nullif(trim(p_album_url), ''),
          coalesce(p_photos, '{}'), coalesce(p_attendee_ids, '{}'), coalesce(trim(p_guests), ''),
          nullif(trim(p_place), ''), p_place_lat, p_place_lng)
  on conflict (event_id) do update set
    body = excluded.body, wikiloc_url = excluded.wikiloc_url, album_url = excluded.album_url,
    photos = excluded.photos, attendee_ids = excluded.attendee_ids, guests = excluded.guests,
    place = excluded.place, place_lat = excluded.place_lat, place_lng = excluded.place_lng;
end;
$$;

revoke execute on function
  public.save_report(uuid, text, text, text, text[], uuid[], text, text, double precision, double precision)
  from public, anon;
grant execute on function
  public.save_report(uuid, text, text, text, text[], uuid[], text, text, double precision, double precision)
  to authenticated;
