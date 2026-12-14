-- Yearly membership fees (calendar years). No online payment: an admin records who has paid.
--  * membership_fee_years: one fee amount per year, the same for everyone. Setting it "opens" the year.
--  * membership_fees: one row per member and year that has been paid.
-- Members read their own payments and every year's amount; all writes go through admin RPCs.

create table public.membership_fee_years (
  year int primary key check (year between 2000 and 2100),
  amount_cents int not null check (amount_cents >= 0),
  created_at timestamptz not null default now()
);

alter table public.membership_fee_years enable row level security;
create policy "fee years: read signed in" on public.membership_fee_years
  for select to authenticated using (true);
revoke all on public.membership_fee_years from anon, authenticated;
grant select on public.membership_fee_years to authenticated;

create table public.membership_fees (
  user_id uuid not null references public.profiles (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  paid_on date not null,
  note text not null default '',
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, year)
);

alter table public.membership_fees enable row level security;
create policy "fees: read own or admin" on public.membership_fees
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.membership_fees from anon, authenticated;
grant select on public.membership_fees to authenticated;

-- Admin list of members (and admins) with contact email and the fee for one year.
create function public.admin_member_list(p_year int)
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  avatar_path text,
  is_federated boolean,
  licence_expires_on date,
  role public.app_role,
  fee_paid_on date,
  fee_note text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, p.phone, p.avatar_path, p.is_federated,
           p.licence_expires_on, p.role, f.paid_on, f.note
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.membership_fees f on f.user_id = p.id and f.year = p_year
     where p.role in ('member', 'admin')
     order by p.full_name, p.id;
end;
$$;

-- Mark (upsert) or unmark (delete) a member's fee for a year.
create function public.set_fee(
  p_user uuid,
  p_year int,
  p_paid boolean,
  p_paid_on date default null,
  p_note text default ''
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not coalesce(public.current_role_of(p_user) in ('member', 'admin'), false) then
    raise exception 'not a member';
  end if;
  if p_paid then
    insert into public.membership_fees (user_id, year, paid_on, note, recorded_by)
    values (p_user, p_year, coalesce(p_paid_on, (now() at time zone 'Europe/Madrid')::date),
            coalesce(p_note, ''), auth.uid())
    on conflict (user_id, year) do update
      set paid_on = excluded.paid_on, note = excluded.note, recorded_by = excluded.recorded_by;
  else
    delete from public.membership_fees where user_id = p_user and year = p_year;
  end if;
end;
$$;

-- Set (or open) a year's fee amount.
create function public.set_fee_year(p_year int, p_amount_cents int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.membership_fee_years (year, amount_cents)
  values (p_year, p_amount_cents)
  on conflict (year) do update set amount_cents = excluded.amount_cents;
end;
$$;

revoke execute on function public.admin_member_list(int),
  public.set_fee(uuid, int, boolean, date, text),
  public.set_fee_year(int, int) from public, anon;
grant execute on function public.admin_member_list(int),
  public.set_fee(uuid, int, boolean, date, text),
  public.set_fee_year(int, int) to authenticated;
