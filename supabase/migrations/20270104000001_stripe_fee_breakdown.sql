-- Online fee payments, part 2 (after 20270103000001_stripe_fee_payments.sql).
--
--  * Pass-through licence: a Stripe payment is club quota + federation licence (+ handling fee).
--    Only the quota and the handling fee are the club's income; the licence part (FEDME
--    habilitació included) is collected for FEEC/FEDME and paid on to them by the club. Each
--    Stripe-paid fee row now stores that split, as frozen in the Checkout Session at checkout.
--  * treasury_fee_income(): a Stripe-paid fee counts its real club quota + handling fee (not the
--    year's amount, and never the licence part); it also returns the licence part, so Tresoreria →
--    Llicències shows what was collected online and is owed to each federation. Manual ticks are
--    unchanged (the year's amount).
--  * Nobody pays twice: stripe_fee_sessions remembers each member's Checkout Session for the year
--    (open, or a SEPA payment processing). Only the Edge Functions (service role) touch it.
--    record_stripe_fee() clears it; stripe_fee_session_event() tracks SEPA in flight. A payment
--    for an already-paid fee is refunded automatically by the webhook (no manual refunds).

alter table public.membership_fees
  add column stripe_club_cents int check (stripe_club_cents is null or stripe_club_cents >= 0),
  add column stripe_licence_cents int check (stripe_licence_cents is null or stripe_licence_cents >= 0),
  add column stripe_handling_cents int check (stripe_handling_cents is null or stripe_handling_cents >= 0),
  add column stripe_licence_federation text check (stripe_licence_federation is null or stripe_licence_federation in ('feec', 'fedme')),
  add column stripe_licence_code text check (stripe_licence_code is null or stripe_licence_code in ('A', 'B', 'C', 'D', 'E')),
  add constraint membership_fees_stripe_licence_check
    check ((stripe_licence_federation is null) = (stripe_licence_code is null)
       and (coalesce(stripe_licence_cents, 0) = 0 or stripe_licence_federation is not null));

-- One remembered Checkout Session per member and year.
create table public.stripe_fee_sessions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  session_id text not null check (length(session_id) between 1 and 255),
  status text not null default 'open' check (status in ('open', 'processing')),
  updated_at timestamptz not null default now(),
  primary key (user_id, year)
);

alter table public.stripe_fee_sessions enable row level security;
revoke all on public.stripe_fee_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.stripe_fee_sessions to service_role;

-- Records a fee paid through Stripe, with its split. Returns:
--   'recorded'      a new paid fee row (the member's tick for that year);
--   'duplicate'     this session was already recorded (webhook retry): nothing changes;
--   'already_paid'  the fee was already ticked (by an admin or another session): nothing changes,
--                   and the webhook refunds the payment automatically;
--   'not_member'    the person is no longer a member or admin: nothing recorded.
-- The split (club / licence / handling) is optional: null for sessions created without it.
drop function public.record_stripe_fee(uuid, int, text, text, int, date);

create function public.record_stripe_fee(
  p_user uuid,
  p_year int,
  p_session_id text,
  p_payment_intent text,
  p_amount_cents int,
  p_paid_on date,
  p_club_cents int default null,
  p_licence_cents int default null,
  p_handling_cents int default null,
  p_licence_federation text default null,
  p_licence_code text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_rows int;
  v_split boolean;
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
  -- Keep the split only when it is whole and adds up to what Stripe charged.
  v_split := p_club_cents is not null and p_licence_cents is not null and p_handling_cents is not null
         and p_amount_cents is not null and p_club_cents + p_licence_cents + p_handling_cents = p_amount_cents;
  insert into public.membership_fees
    (user_id, year, paid_on, note, recorded_by, stripe_session_id, stripe_payment_intent, stripe_amount_cents,
     stripe_club_cents, stripe_licence_cents, stripe_handling_cents, stripe_licence_federation, stripe_licence_code)
  values
    (p_user, p_year, coalesce(p_paid_on, (now() at time zone 'Europe/Madrid')::date), 'Stripe', null,
     p_session_id, nullif(btrim(coalesce(p_payment_intent, '')), ''), p_amount_cents,
     case when v_split then p_club_cents end,
     case when v_split then p_licence_cents end,
     case when v_split then p_handling_cents end,
     case when v_split and p_licence_cents > 0 then p_licence_federation end,
     case when v_split and p_licence_cents > 0 then p_licence_code end)
  on conflict (user_id, year) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then
    delete from public.stripe_fee_sessions where user_id = p_user and year = p_year;
    return 'recorded';
  end if;
  delete from public.stripe_fee_sessions where user_id = p_user and year = p_year and session_id = p_session_id;
  return 'already_paid';
end;
$$;

revoke all on function public.record_stripe_fee(uuid, int, text, text, int, date, int, int, int, text, text) from public, anon, authenticated;
grant execute on function public.record_stripe_fee(uuid, int, text, text, int, date, int, int, int, text, text) to service_role;

-- The webhook's view of a session that did not pay (yet):
--   'processing'  checkout completed with a delayed method (SEPA): no new payment until it settles.
--                 Only for the member's remembered session, and never once the fee is paid.
--   'release'     the SEPA payment failed or the session expired: the member may pay again.
-- Returns 'ok' or 'ignored'.
create function public.stripe_fee_session_event(p_user uuid, p_year int, p_session_id text, p_event text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_rows int;
begin
  if p_event = 'processing' then
    if exists (select 1 from public.membership_fees where user_id = p_user and year = p_year) then
      return 'ignored';
    end if;
    insert into public.stripe_fee_sessions (user_id, year, session_id, status)
    values (p_user, p_year, p_session_id, 'processing')
    on conflict (user_id, year) do update set session_id = excluded.session_id, status = 'processing', updated_at = now();
    return 'ok';
  elsif p_event = 'release' then
    delete from public.stripe_fee_sessions where user_id = p_user and year = p_year and session_id = p_session_id;
    get diagnostics v_rows = row_count;
    return case when v_rows = 1 then 'ok' else 'ignored' end;
  end if;
  raise exception 'invalid event';
end;
$$;

revoke all on function public.stripe_fee_session_event(uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.stripe_fee_session_event(uuid, int, text, text) to service_role;

-- The treasury's fee lines: amount_cents is the club's income (Stripe with split: quota +
-- handling fee; otherwise the year's amount), plus the licence part collected for the federation.
drop function public.treasury_fee_income();

create function public.treasury_fee_income()
returns table (
  paid_on date,
  fee_year int,
  user_id uuid,
  member_name text,
  avatar_path text,
  amount_cents bigint,
  via_stripe boolean,
  handling_cents int,
  licence_cents int,
  licence_federation text,
  licence_code text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select f.paid_on, f.year, f.user_id, coalesce(nullif(btrim(p.full_name), ''), u.email)::text, p.avatar_path,
           case when f.stripe_club_cents is not null
                then (f.stripe_club_cents + coalesce(f.stripe_handling_cents, 0))::bigint
                else y.amount_cents::bigint end,
           f.stripe_session_id is not null,
           f.stripe_handling_cents,
           f.stripe_licence_cents,
           f.stripe_licence_federation,
           f.stripe_licence_code
      from public.membership_fees f
      join public.profiles p on p.id = f.user_id
      left join auth.users u on u.id = f.user_id
      left join public.membership_fee_years y on y.year = f.year
     order by f.paid_on, f.year, p.full_name;
end;
$$;

revoke execute on function public.treasury_fee_income() from public, anon;
grant execute on function public.treasury_fee_income() to authenticated;
