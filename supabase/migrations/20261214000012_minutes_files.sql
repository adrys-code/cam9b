-- Meeting minutes files: one PDF or photo per meeting in the private `minutes` bucket (created in
-- 20261214000003), stored as <event_id>/<file>. Only the meeting's organizer or an admin writes it;
-- members read it (through a signed URL). events.minutes_path is set only through set_minutes_path().

-- The old rule let any member write under their own <uid>/ folder: replace it.
drop policy "minutes: write own folder" on storage.objects;
drop policy "minutes: update own folder" on storage.objects;
drop policy "minutes: delete own folder" on storage.objects;
drop policy "minutes: members read" on storage.objects;

-- True when the object's first folder is a meeting the caller organizes (or the caller is admin).
-- Compared as text so a folder that is not a uuid simply denies instead of raising.
create function public.can_manage_minutes(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
     where e.id::text = (storage.foldername(p_name))[1]
       and e.type = 'meeting'
       and (e.created_by = auth.uid() or public.is_admin())
  )
$$;

create policy "minutes: organizer insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'minutes' and public.can_manage_minutes(name));
create policy "minutes: organizer update" on storage.objects
  for update to authenticated
  using (bucket_id = 'minutes' and public.can_manage_minutes(name))
  with check (bucket_id = 'minutes' and public.can_manage_minutes(name));
create policy "minutes: organizer delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'minutes' and public.can_manage_minutes(name));
-- Members (is_member() includes admins) read; the organizer reads what they manage.
create policy "minutes: members or organizer read" on storage.objects
  for select to authenticated
  using (bucket_id = 'minutes' and (public.is_member() or public.can_manage_minutes(name)));

-- No direct writes of minutes_path: set_minutes_path() checks the type and the folder.
revoke update (minutes_path) on public.events from authenticated;

-- Sets (or clears, with null) the minutes file of a meeting; organizer or admin only. The path must be
-- an existing object under <event_id>/ in the minutes bucket. Returns the previous path so the caller
-- can remove the replaced file.
create function public.set_minutes_path(p_event uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  old_path text;
begin
  if auth.uid() is null or not public.is_event_organizer(p_event)
     or not exists (select 1 from public.events where id = p_event and type = 'meeting') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_path is not null and (
       p_path not like p_event::text || '/%' or p_path like '%..%'
       or not exists (select 1 from storage.objects where bucket_id = 'minutes' and name = p_path)) then
    raise exception 'invalid minutes path' using errcode = '22023';
  end if;
  select minutes_path into old_path from public.events where id = p_event;
  update public.events set minutes_path = p_path where id = p_event;
  return old_path;
end;
$$;

revoke execute on function public.can_manage_minutes(text), public.set_minutes_path(uuid, text) from public, anon;
grant execute on function public.can_manage_minutes(text), public.set_minutes_path(uuid, text) to authenticated;
