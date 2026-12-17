-- Online fee payments (Stripe Checkout). A member pays their yearly fee from the profile; the
-- Stripe webhook (Edge Function stripe-webhook, service role) then records it exactly where an
-- admin's manual "paid" tick goes: a membership_fees row for (user, year). Nothing here knows
-- which Stripe account is used: keys live only in Edge Function secrets (see docs/STRIPE.md).
--
--  * membership_fees gets the Stripe Checkout Session id, the PaymentIntent id and the amount
--    charged, for traceability. A row with a session id is a fee paid online ("via Stripe").
--    The session id is unique: the webhook may be retried and must record each payment once.
--  * payment_settings: one row with the optional handling fee («Despeses de gestió», default 0)
--    that Checkout adds as its own line. Admins read and change it in Tresoreria.
--  * record_stripe_fee(): the webhook's only write. Service role only. Never overwrites an
--    existing tick (manual or online): it reports 'already_paid' and changes nothing.
--  * admin_member_list() and treasury_fee_income() also say whether a fee came via Stripe.

alter table public.membership_fees
  add column stripe_session_id text unique check (stripe_session_id is null or length(stripe_session_id) <= 255),
  add column stripe_payment_intent text check (stripe_payment_intent is null or length(stripe_payment_intent) <= 255),
  add column stripe_amount_cents int check (stripe_amount_cents is null or stripe_amount_cents >= 0);

create table public.payment_settings (
  id boolean primary key default true check (id),
  handling_fee_cents int not null default 0 check (handling_fee_cents between 0 and 10000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.payment_settings (id) values (true) on conflict (id) do nothing;

alter table public.payment_settings enable row level security;
create policy "payment settings: admin read" on public.payment_settings
  for select to authenticated using (public.is_admin());
revoke all on public.payment_settings from public, anon, authenticated;
grant select (handling_fee_cents, updated_at) on public.payment_settings to authenticated;
grant select on public.payment_settings to service_role;

-- Admins set the handling fee (integer cents, 0 = none, at most 100 €).
create function public.set_handling_fee(p_cents int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_cents is null or p_cents < 0 or p_cents > 10000 then
    raise exception 'invalid handling fee';
  end if;
  update public.payment_settings set handling_fee_cents = p_cents, updated_by = auth.uid(), updated_at = now()
   where id;
end;
$$;

revoke all on function public.set_handling_fee(int) from public, anon;
grant execute on function public.set_handling_fee(int) to authenticated;

-- Records a fee paid through Stripe. Returns:
--   'recorded'      a new paid fee row (the member's tick for that year);
--   'duplicate'     this session was already recorded (webhook retry): nothing changes;
--   'already_paid'  the fee was already ticked (by an admin or another session): nothing changes,
--                   the payment needs a manual look (refund) in the Stripe dashboard;
--   'not_member'    the person is no longer a member or admin: nothing recorded.
create function public.record_stripe_fee(
  p_user uuid,
  p_year int,
  p_session_id text,
  p_payment_intent text,
  p_amount_cents int,
  p_paid_on date
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_rows int;
begin
  if p_session_id is null or btrim(p_session_id) = '' then
    raise exception 'missing session id';
  end if;
  if exists (select 1 from public.membership_fees where stripe_session_id = p_session_id) then
    return 'duplicate';
  end if;
  if not coalesce(public.current_role_of(p_user) in ('member', 'admin'), false) then
    return 'not_member';
  end if;
  insert into public.membership_fees
    (user_id, year, paid_on, note, recorded_by, stripe_session_id, stripe_payment_intent, stripe_amount_cents)
  values
    (p_user, p_year, coalesce(p_paid_on, (now() at time zone 'Europe/Madrid')::date), 'Stripe', null,
     p_session_id, nullif(btrim(coalesce(p_payment_intent, '')), ''), p_amount_cents)
  on conflict (user_id, year) do nothing;
  get diagnostics v_rows = row_count;
  return case when v_rows = 1 then 'recorded' else 'already_paid' end;
end;
$$;

revoke all on function public.record_stripe_fee(uuid, int, text, text, int, date) from public, anon, authenticated;
grant execute on function public.record_stripe_fee(uuid, int, text, text, int, date) to service_role;

-- The admin list (as in 20261226000001_admin_users.sql) plus whether the year's fee came via Stripe.
drop function public.admin_member_list(int);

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
  fee_note text,
  fee_via_stripe boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, p.phone, p.avatar_path, p.is_federated,
           p.licence_expires_on, p.role,
           case when p.role <> 'user' then f.paid_on end,
           case when p.role <> 'user' then f.note end,
           coalesce(p.role <> 'user' and f.stripe_session_id is not null, false)
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.membership_fees f on f.user_id = p.id and f.year = p_year
     order by p.full_name, p.id;
end;
$$;

revoke execute on function public.admin_member_list(int) from public, anon;
grant execute on function public.admin_member_list(int) to authenticated;

-- The treasury's fee lines (as in 20261229000001_fee_income_per_member.sql) plus "via Stripe".
drop function public.treasury_fee_income();

create function public.treasury_fee_income()
returns table (paid_on date, fee_year int, user_id uuid, member_name text, avatar_path text, amount_cents bigint, via_stripe boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select f.paid_on, f.year, f.user_id, coalesce(nullif(btrim(p.full_name), ''), u.email)::text, p.avatar_path,
           y.amount_cents::bigint, f.stripe_session_id is not null
      from public.membership_fees f
      join public.profiles p on p.id = f.user_id
      left join auth.users u on u.id = f.user_id
      left join public.membership_fee_years y on y.year = f.year
     order by f.paid_on, f.year, p.full_name;
end;
$$;

revoke execute on function public.treasury_fee_income() from public, anon;
grant execute on function public.treasury_fee_income() to authenticated;
