-- Phase 3: club gear inventory and date-based reservations.

create type public.gear_category as enum ('rope', 'hardware', 'protection', 'snow', 'camping', 'other');
create type public.gear_status as enum ('reserved', 'picked_up', 'returned', 'cancelled');

create table public.gear_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  category public.gear_category not null default 'other',
  photo_path text,
  total_qty int not null check (total_qty > 0),
  notes text not null default '',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.gear_items_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger gear_items_before_update
  before update on public.gear_items
  for each row execute function public.gear_items_before_update();

create table public.gear_reservations (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.gear_items (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  qty int not null check (qty > 0),
  pickup_date date not null,
  return_date date not null,
  status public.gear_status not null default 'reserved',
  incident text,
  picked_up_at timestamptz,
  returned_at timestamptz,
  -- Email bookkeeping, written only by the server (edge functions with the service role).
  notified_reserved_at timestamptz,
  notified_incident_at timestamptz,
  last_reminded_at timestamptz,
  created_at timestamptz not null default now(),
  check (return_date >= pickup_date)
);
create index gear_reservations_item on public.gear_reservations (item_id, pickup_date);
create index gear_reservations_user on public.gear_reservations (user_id);

-- RLS: items are visible to members only; admins manage them.
alter table public.gear_items enable row level security;
create policy "gear_items: members read" on public.gear_items
  for select to anon, authenticated using (public.is_member());
create policy "gear_items: admin insert" on public.gear_items
  for insert to authenticated with check (public.is_admin());
create policy "gear_items: admin update" on public.gear_items
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "gear_items: admin delete" on public.gear_items
  for delete to authenticated using (public.is_admin());

revoke all on public.gear_items from anon, authenticated;
-- anon gets the grant but no matching row: it reads zero rows instead of an error.
grant select on public.gear_items to anon, authenticated;
grant insert, delete on public.gear_items to authenticated;
grant update (name, category, photo_path, total_qty, notes, archived) on public.gear_items to authenticated;

-- RLS: reservations are read by their owner and admins; all writes go through the functions below.
alter table public.gear_reservations enable row level security;
create policy "gear_reservations: own or admin read" on public.gear_reservations
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

revoke all on public.gear_reservations from anon, authenticated;
grant select (id, item_id, user_id, qty, pickup_date, return_date, status, incident, picked_up_at,
  returned_at, created_at)
  on public.gear_reservations to authenticated;

-- Units of an item taken in [p_from, p_to] (inclusive). The single definition of occupancy:
-- a reservation not returned nor cancelled occupies from pickup to return; once its return date has
-- passed (Madrid) and it is still open, it occupies every date from pickup on until it is returned,
-- since gear that is not back cannot be promised to anyone.
create function public.gear_used(p_item uuid, p_from date, p_to date) returns int
language sql stable set search_path = '' as $$
  select coalesce(sum(r.qty), 0)::int
    from public.gear_reservations r
   where r.item_id = p_item
     and r.status in ('reserved', 'picked_up')
     and r.pickup_date <= p_to
     and (r.return_date >= p_from or r.return_date < (now() at time zone 'Europe/Madrid')::date)
$$;

-- Free units per item (not archived) for a date range. Members only; anyone else gets no rows.
create function public.gear_availability(p_from date, p_to date)
returns table (item_id uuid, available int)
language sql stable security definer set search_path = '' as $$
  select i.id, greatest(i.total_qty - public.gear_used(i.id, p_from, p_to), 0)
    from public.gear_items i
   where not i.archived and public.is_member()
   order by i.id
$$;

create function public.reserve_gear(p_item uuid, p_qty int, p_from date, p_to date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  item public.gear_items;
  res_id uuid;
begin
  if auth.uid() is null or not public.is_member() then
    raise exception 'not allowed';
  end if;
  -- Lock the item: concurrent reservations of the same item run one after the other, and the
  -- occupancy below (a new statement) sees whatever the previous one committed.
  select * into item from public.gear_items where id = p_item for update;
  if item.id is null then
    raise exception 'not allowed';
  end if;
  if item.archived then
    raise exception 'archived';
  end if;
  if p_from is null or p_to is null or p_to < p_from
     or p_from < (now() at time zone 'Europe/Madrid')::date then
    raise exception 'invalid dates';
  end if;
  if p_qty is null or p_qty < 1 then
    raise exception 'invalid quantity';
  end if;
  if public.gear_used(p_item, p_from, p_to) + p_qty > item.total_qty then
    raise exception 'not enough';
  end if;
  insert into public.gear_reservations (item_id, user_id, qty, pickup_date, return_date)
  values (p_item, auth.uid(), p_qty, p_from, p_to)
  returning id into res_id;
  return res_id;
end;
$$;

-- Locks a reservation the caller may act on (owner or admin); 'not allowed' otherwise, also when
-- it does not exist, so ids of others' reservations reveal nothing.
create function public.gear_reservation_for_update(p_res uuid) returns public.gear_reservations
language plpgsql security definer set search_path = '' as $$
declare r public.gear_reservations;
begin
  select * into r from public.gear_reservations where id = p_res for update;
  if auth.uid() is null or r.id is null or not (r.user_id = auth.uid() or public.is_admin()) then
    raise exception 'not allowed';
  end if;
  return r;
end;
$$;

create function public.pick_up_gear(p_res uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.gear_reservations := public.gear_reservation_for_update(p_res);
begin
  if r.status <> 'reserved' then
    raise exception 'invalid state';
  end if;
  update public.gear_reservations set status = 'picked_up', picked_up_at = now() where id = p_res;
end;
$$;

create function public.return_gear(p_res uuid, p_incident text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.gear_reservations := public.gear_reservation_for_update(p_res);
begin
  if r.status not in ('reserved', 'picked_up') then
    raise exception 'invalid state';
  end if;
  update public.gear_reservations
     set status = 'returned', returned_at = now(), incident = nullif(btrim(p_incident), '')
   where id = p_res;
end;
$$;

create function public.cancel_gear(p_res uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.gear_reservations := public.gear_reservation_for_update(p_res);
begin
  if r.status <> 'reserved' then
    raise exception 'invalid state';
  end if;
  update public.gear_reservations set status = 'cancelled' where id = p_res;
end;
$$;

-- Internal helpers: callable only from the functions above (they run as the owner).
revoke execute on function
  public.gear_used(uuid, date, date), public.gear_reservation_for_update(uuid)
  from public, anon, authenticated;
revoke execute on function
  public.gear_availability(date, date), public.reserve_gear(uuid, int, date, date),
  public.pick_up_gear(uuid), public.return_gear(uuid, text), public.cancel_gear(uuid)
  from public, anon;
grant execute on function
  public.gear_availability(date, date), public.reserve_gear(uuid, int, date, date),
  public.pick_up_gear(uuid), public.return_gear(uuid, text), public.cancel_gear(uuid)
  to authenticated;

-- Storage: gear photos are public; only admins upload, replace or delete them.
insert into storage.buckets (id, name, public) values ('gear-photos', 'gear-photos', true)
  on conflict (id) do nothing;

create policy "gear-photos: admin read" on storage.objects
  for select to authenticated using (bucket_id = 'gear-photos' and public.is_admin());
create policy "gear-photos: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'gear-photos' and public.is_admin());
create policy "gear-photos: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'gear-photos' and public.is_admin());
create policy "gear-photos: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'gear-photos' and public.is_admin());
