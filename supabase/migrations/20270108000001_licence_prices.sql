-- Editable fee catalogue: the yearly prices live in the database, set in Tresoreria, instead of
-- in the code (supabase/functions/_shared/licenceCatalogue.ts held them until now).
--  * The club quota of year N is membership_fee_years.amount_cents (Tresoreria's fee amount): the
--    online payment charges it, the form shows it, manual ticks count it.
--  * licence_prices: the federation part of each licence (FEEC/FEDME, codes A-E) per year.
--    Everyone signed in reads them (the member form shows them); admins set them with
--    set_licence_prices(). Opening a year (set_fee_year) copies the newest earlier year's prices,
--    so the form and the payment keep working until an admin adjusts them.
-- The migration seeds the prices the code had (2027 only: there never were 2026 prices), so
-- nothing changes after deploying.

create table public.licence_prices (
  year int not null check (year between 2000 and 2100),
  federation text not null check (federation in ('feec', 'fedme')),
  code text not null check (code in ('A', 'B', 'C', 'D', 'E')),
  cents int not null check (cents between 0 and 10000000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (year, federation, code)
);

alter table public.licence_prices enable row level security;
create policy "licence prices: read signed in" on public.licence_prices
  for select to authenticated using (true);
revoke all on public.licence_prices from anon, authenticated;
grant select on public.licence_prices to authenticated;
grant select on public.licence_prices to service_role;

-- The catalogue the code had: «Llicències Majors» 2027, FEEC (no habilitada) and FEDME (habilitada).
insert into public.licence_prices (year, federation, code, cents) values
  (2027, 'feec', 'A', 6605), (2027, 'feec', 'B', 8090), (2027, 'feec', 'C', 13520),
  (2027, 'feec', 'D', 20320), (2027, 'feec', 'E', 118815),
  (2027, 'fedme', 'A', 8155), (2027, 'fedme', 'B', 9640), (2027, 'fedme', 'C', 15070),
  (2027, 'fedme', 'D', 21870), (2027, 'fedme', 'E', 120365)
on conflict (year, federation, code) do nothing;

-- A year already open after 2027 was charged the 2027 prices (the code's fallback): it keeps them.
insert into public.licence_prices (year, federation, code, cents)
select y.year, lp.federation, lp.code, lp.cents
  from public.membership_fee_years y
  cross join public.licence_prices lp
 where y.year > 2027 and lp.year = 2027
on conflict (year, federation, code) do nothing;

-- A year's licence prices, all at once: {"feec": {"A": 6605, ...}, "fedme": {...}} in integer
-- cents, every federation and code present. Only for a year opened in Tresoreria.
create function public.set_licence_prices(p_year int, p_prices jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  f text;
  c text;
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.membership_fee_years where year = p_year) then
    raise exception 'year not open';
  end if;
  foreach f in array array['feec', 'fedme'] loop
    foreach c in array array['A', 'B', 'C', 'D', 'E'] loop
      v := p_prices -> f -> c;
      if v is null or jsonb_typeof(v) <> 'number' or (v #>> '{}') !~ '^\d{1,8}$' then
        raise exception 'bad prices';
      end if;
    end loop;
  end loop;
  insert into public.licence_prices (year, federation, code, cents, updated_by, updated_at)
  select p_year, f.f, c.c, (p_prices -> f.f ->> c.c)::int, auth.uid(), now()
    from unnest(array['feec', 'fedme']) as f(f)
   cross join unnest(array['A', 'B', 'C', 'D', 'E']) as c(c)
  on conflict (year, federation, code) do update
    set cents = excluded.cents, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end;
$$;

revoke execute on function public.set_licence_prices(int, jsonb) from public, anon;
grant execute on function public.set_licence_prices(int, jsonb) to authenticated;

-- Set (or open) a year's fee amount (the club quota). A year without licence prices gets a copy
-- of the newest earlier year's; prices already there are never touched (re-saving the amount
-- keeps them).
create or replace function public.set_fee_year(p_year int, p_amount_cents int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.membership_fee_years (year, amount_cents)
  values (p_year, p_amount_cents)
  on conflict (year) do update set amount_cents = excluded.amount_cents;
  if not exists (select 1 from public.licence_prices where year = p_year) then
    insert into public.licence_prices (year, federation, code, cents, updated_by)
    select p_year, lp.federation, lp.code, lp.cents, auth.uid()
      from public.licence_prices lp
     where lp.year = (select max(year) from public.licence_prices where year < p_year)
    on conflict (year, federation, code) do nothing;
  end if;
end;
$$;

revoke execute on function public.set_fee_year(int, int) from public, anon;
grant execute on function public.set_fee_year(int, int) to authenticated;
