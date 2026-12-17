-- Material: reserve several items at once for one date range («La teva reserva» on /material).
-- p_items is a JSON list [{"item": uuid, "qty": int}, …]. All or nothing: each line goes through
-- reserve_gear (same checks and errors), inside this one call, so any failure undoes the whole
-- booking. The same item twice counts once, with the quantities added up. Returns the reservation
-- ids in the order the items first appear.
create function public.reserve_gear_many(p_items jsonb, p_from date, p_to date) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  line record;
  ids uuid[] := '{}';
begin
  if auth.uid() is null or not public.is_member() then
    raise exception 'not allowed';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid quantity';
  end if;
  if jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'invalid quantity';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e -> 'qty') is distinct from 'number'
       or case when (e ->> 'qty') ~ '^[0-9]{1,6}$' then (e ->> 'qty')::int < 1 else true end
  ) then
    raise exception 'invalid quantity';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where coalesce(e ->> 'item', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'not allowed';
  end if;

  -- Lock every item first, always in id order: two bookings listing the same items in a different
  -- order wait for each other instead of deadlocking. reserve_gear locks them again (a no-op).
  perform 1 from public.gear_items
    where id in (select (e ->> 'item')::uuid from jsonb_array_elements(p_items) e)
    order by id
    for update;

  for line in
    select (e ->> 'item')::uuid as item, sum((e ->> 'qty')::int)::int as qty, min(n) as first
    from jsonb_array_elements(p_items) with ordinality as x(e, n)
    group by 1
    order by first
  loop
    ids := ids || public.reserve_gear(line.item, line.qty, p_from, p_to);
  end loop;
  return ids;
end;
$$;

revoke execute on function public.reserve_gear_many(jsonb, date, date) from public, anon;
grant execute on function public.reserve_gear_many(jsonb, date, date) to authenticated;
