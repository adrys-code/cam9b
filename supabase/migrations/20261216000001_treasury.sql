-- Treasury (Tresoreria): the club's cash, by calendar year. Admins only: nobody else can read or
-- write anything here, signed in or not.
--  * treasury_movements: income and expenses an admin records (amounts in integer cents).
--  * treasury_settings: the single starting point (first year and its opening balance). Each later
--    year opens with the previous year's closing balance, computed by the app.
--  * treasury_fee_income(): member fee payments, read from membership_fees. Fees are never typed in
--    as movements (the 'fees' category is refused here), so they cannot be counted twice.
--  * treasury-receipts: private bucket for receipt photos and PDFs, stored as <year>/<file>.

create table public.treasury_movements (
  id uuid primary key default gen_random_uuid(),
  occurred_on date not null check (occurred_on between '2000-01-01' and '2100-12-31'),
  kind text not null check (kind in ('income', 'expense')),
  amount_cents int not null check (amount_cents > 0),
  concept text not null check (btrim(concept) <> '' and length(concept) <= 200),
  -- 'fees' (member fees) is a treasury category too, but only fed by membership_fees.
  category text not null check (category in ('events', 'material', 'outings', 'insurance', 'other')),
  event_id uuid references public.events (id) on delete set null,
  notes text not null default '' check (length(notes) <= 2000),
  receipt_path text check (receipt_path ~ '^[0-9]{4}/[A-Za-z0-9_-]+\.(pdf|jpg)$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index treasury_movements_occurred_on on public.treasury_movements (occurred_on);
create index treasury_movements_event on public.treasury_movements (event_id);

create table public.treasury_settings (
  id boolean primary key default true check (id),
  start_year int not null check (start_year between 2000 and 2100),
  opening_balance_cents int not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Who created / last changed a row and when: set here from the caller, never by the client.
create function public.treasury_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and tg_table_name = 'treasury_movements' then
    new.created_by := auth.uid();
    new.created_at := now();
  elsif tg_op = 'UPDATE' and tg_table_name = 'treasury_movements' then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger treasury_movements_stamp before insert or update on public.treasury_movements
  for each row execute function public.treasury_stamp();
create trigger treasury_settings_stamp before insert or update on public.treasury_settings
  for each row execute function public.treasury_stamp();

alter table public.treasury_movements enable row level security;
create policy "treasury movements: admin read" on public.treasury_movements
  for select to authenticated using (public.is_admin());
create policy "treasury movements: admin insert" on public.treasury_movements
  for insert to authenticated with check (public.is_admin());
create policy "treasury movements: admin update" on public.treasury_movements
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "treasury movements: admin delete" on public.treasury_movements
  for delete to authenticated using (public.is_admin());

alter table public.treasury_settings enable row level security;
create policy "treasury settings: admin read" on public.treasury_settings
  for select to authenticated using (public.is_admin());
create policy "treasury settings: admin insert" on public.treasury_settings
  for insert to authenticated with check (public.is_admin());
create policy "treasury settings: admin update" on public.treasury_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Column grants: anon gets nothing; authenticated only what the admin screens use (RLS then
-- limits every row to admins). The audit columns are written by the trigger only.
revoke all on public.treasury_movements, public.treasury_settings from anon, authenticated;
grant select (id, occurred_on, kind, amount_cents, concept, category, event_id, notes, receipt_path,
              created_by, created_at, updated_by, updated_at)
  on public.treasury_movements to authenticated;
grant insert (occurred_on, kind, amount_cents, concept, category, event_id, notes, receipt_path),
      update (occurred_on, kind, amount_cents, concept, category, event_id, notes, receipt_path)
  on public.treasury_movements to authenticated;
grant delete on public.treasury_movements to authenticated;
grant select (id, start_year, opening_balance_cents, updated_by, updated_at) on public.treasury_settings to authenticated;
grant insert (start_year, opening_balance_cents), update (start_year, opening_balance_cents)
  on public.treasury_settings to authenticated;

-- Member fee income for the treasury: fee payments grouped by payment day and fee year, with the
-- total (payments × that year's fee; null when the year has no amount set). Cash basis: a fee is
-- income on the day it was paid. No member names leave the database.
create function public.treasury_fee_income()
returns table (paid_on date, fee_year int, payments int, amount_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select f.paid_on, f.year, count(*)::int, (count(*) * y.amount_cents)::bigint
      from public.membership_fees f
      left join public.membership_fee_years y on y.year = f.year
     group by f.paid_on, f.year, y.amount_cents
     order by f.paid_on, f.year;
end;
$$;

revoke execute on function public.treasury_fee_income() from public, anon;
grant execute on function public.treasury_fee_income() to authenticated;
revoke execute on function public.treasury_stamp() from public, anon, authenticated;

-- Receipts: private, admin-only, PDFs and (compressed) JPEG photos up to 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('treasury-receipts', 'treasury-receipts', false, 10485760, array['application/pdf', 'image/jpeg'])
  on conflict (id) do nothing;

create policy "treasury-receipts: admin read" on storage.objects
  for select to authenticated using (bucket_id = 'treasury-receipts' and public.is_admin());
create policy "treasury-receipts: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'treasury-receipts' and public.is_admin());
create policy "treasury-receipts: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'treasury-receipts' and public.is_admin())
  with check (bucket_id = 'treasury-receipts' and public.is_admin());
create policy "treasury-receipts: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'treasury-receipts' and public.is_admin());
