-- Admins delete an archived gear item forever, with its reservation history. Refused while the item
-- still has open reservations (reserved / picked up): that gear is promised or out.
-- Returns the item's photo path so the client removes the object through the Storage API
-- (storage.protect_delete blocks direct SQL deletes, and they would not remove the file anyway);
-- null when there is no photo or another item still uses it.
create function public.admin_delete_gear_item(p_item uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  item public.gear_items;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- Lock the item: a reservation made meanwhile (reserve_gear locks it too) waits for this.
  select * into item from public.gear_items where id = p_item for update;
  if item.id is null then
    raise exception 'not found';
  end if;
  if not item.archived then
    raise exception 'not archived';
  end if;
  if exists (
    select 1 from public.gear_reservations
     where item_id = p_item and status in ('reserved', 'picked_up')
  ) then
    raise exception 'open reservations';
  end if;
  -- gear_reservations.item_id is `on delete cascade`, but the history goes explicitly: deleting it
  -- is the point of this function, not a side effect of the FK.
  delete from public.gear_reservations where item_id = p_item;
  delete from public.gear_items where id = p_item;
  if item.photo_path is not null
     and not exists (select 1 from public.gear_items where photo_path = item.photo_path) then
    return item.photo_path;
  end if;
  return null;
end;
$$;

revoke execute on function public.admin_delete_gear_item(uuid) from public, anon;
grant execute on function public.admin_delete_gear_item(uuid) to authenticated;
