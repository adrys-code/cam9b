-- Crònicas are for outings (/sortides/<id>) and club events (/esdeveniments/<id>). Meetings are
-- internal and have minutes instead: save_report refuses them (same body otherwise).
create or replace function public.save_report(
  p_event uuid, p_body text, p_wikiloc_url text, p_album_url text,
  p_photos text[], p_attendee_ids uuid[], p_guests text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_event_organizer(p_event) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.events e where e.id = p_event and e.type = 'meeting') then
    raise exception 'meetings have minutes, not a report' using errcode = '42501';
  end if;
  insert into public.outing_reports (event_id, body, wikiloc_url, album_url, photos, attendee_ids, guests)
  values (p_event, coalesce(trim(p_body), ''), nullif(trim(p_wikiloc_url), ''), nullif(trim(p_album_url), ''),
          coalesce(p_photos, '{}'), coalesce(p_attendee_ids, '{}'), coalesce(trim(p_guests), ''))
  on conflict (event_id) do update set
    body = excluded.body, wikiloc_url = excluded.wikiloc_url, album_url = excluded.album_url,
    photos = excluded.photos, attendee_ids = excluded.attendee_ids, guests = excluded.guests;
end;
$$;
