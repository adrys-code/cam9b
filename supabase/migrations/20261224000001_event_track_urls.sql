-- Several Wikiloc links per event, like the GPX tracks (event_tracks).
-- * events.track_urls: the Wikiloc links of the event, in order (https on wikiloc.com, at most 20).
--   One list per event, edited from the event editor and from the crònica editor; the crònica page
--   and the event page show the same links.
-- * events.track_url stays for older app versions: a trigger keeps it equal to the first link, and
--   a write of track_url alone (an older app) replaces the first link.
-- * Backfill: the event's own link, then the crònica's Wikiloc link when it is a different one.

create function public.all_wikiloc_urls(p_urls text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(u ~* '^https://([a-z0-9-]+\.)?wikiloc\.com/'), true) from unnest(p_urls) u
$$;

alter table public.events
  add column track_urls text[] not null default '{}',
  add constraint events_track_urls check (public.all_wikiloc_urls(track_urls) and cardinality(track_urls) <= 20);

create function public.events_sync_track_urls() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if cardinality(new.track_urls) = 0 and new.track_url is not null then
      new.track_urls := array[new.track_url];
    end if;
  elsif new.track_urls is distinct from old.track_urls then
    null; -- the list wins; track_url follows below
  elsif new.track_url is distinct from old.track_url then
    -- An older app edited the single link: it is the first one.
    new.track_urls := case when new.track_url is null then coalesce(old.track_urls[2:], '{}')
                           else array[new.track_url] || coalesce(old.track_urls[2:], '{}') end;
  end if;
  new.track_url := new.track_urls[1];
  return new;
end;
$$;
create trigger events_sync_track_urls before insert or update on public.events
  for each row execute function public.events_sync_track_urls();

grant select (track_urls) on public.events to anon, authenticated;
grant update (track_urls) on public.events to authenticated;
grant execute on function public.all_wikiloc_urls(text[]) to anon, authenticated;

-- Backfill (the trigger copies track_url into an empty list on insert only, so do it here).
update public.events set track_urls = array[track_url] where track_url is not null and cardinality(track_urls) = 0;
update public.events e
   set track_urls = e.track_urls || r.wikiloc_url
  from public.outing_reports r
 where r.event_id = e.id
   and r.wikiloc_url ~* '^https://([a-z0-9-]+\.)?wikiloc\.com/'
   and not (r.wikiloc_url = any (e.track_urls));
