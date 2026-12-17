begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Fixtures (fake users): admin (seeded email), three members and a plain user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000006fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000006f1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000006f2', 'bernat@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-0000000006f3', 'carla@test.cat', '{"full_name":"Carla Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000006f4', 'dani@test.cat', '{"full_name":"Dani Soci"}', now());
update public.profiles set role = 'member'
 where id in ('00000000-0000-0000-0000-0000000006f1', '00000000-0000-0000-0000-0000000006f2',
              '00000000-0000-0000-0000-0000000006f3', '00000000-0000-0000-0000-0000000006f4');
insert into public.membership_fee_years (year, amount_cents) values (2027, 3000) on conflict (year) do update set amount_cents = 3000;

-- Remembered sessions: only the Edge Functions (service role).
set local role anon;
select throws_ok($$select * from public.stripe_fee_sessions$$, '42501', null, 'anon cannot read the remembered sessions');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000006f1","role":"authenticated"}';
select throws_ok($$select * from public.stripe_fee_sessions$$, '42501', null, 'a member cannot read the remembered sessions');
select throws_ok(
  $$insert into public.stripe_fee_sessions (user_id, year, session_id) values ('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_x')$$,
  '42501', null, 'a member cannot write a remembered session');
select throws_ok(
  $$select public.stripe_fee_session_event('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_x', 'release')$$,
  '42501', null, 'a member cannot change a session''s state');
select throws_ok(
  $$select public.record_stripe_fee('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_x', null, 3000, null, 3000, 0, 0, null, null)$$,
  '42501', null, 'a member cannot record a payment');

-- The Edge Functions.
reset role;
set local role service_role;
insert into public.stripe_fee_sessions (user_id, year, session_id) values ('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_open_a');
select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_open_a', 'pi_a', 3000 + 8155 + 150, '2027-01-04',
                           3000, 8155, 150, 'fedme', 'A'),
  'recorded', 'a payment with its split is recorded');
select is(
  (select stripe_club_cents || '|' || stripe_licence_cents || '|' || stripe_handling_cents || '|' || stripe_licence_federation || '|' || stripe_licence_code
     from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000006f1' and year = 2027),
  '3000|8155|150|fedme|A', 'the split is stored with the fee');
select is((select count(*)::int from public.stripe_fee_sessions where user_id = '00000000-0000-0000-0000-0000000006f1'), 0,
  'recording the payment forgets the open session');

select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000006f2', 2027, 'cs_b', 'pi_b', 3000, '2027-01-05', 3000, 0, 0, null, null),
  'recorded', 'a club-only payment is recorded');
select is(
  (select coalesce(stripe_licence_federation, '-') || '|' || stripe_licence_cents from public.membership_fees
    where user_id = '00000000-0000-0000-0000-0000000006f2' and year = 2027),
  '-|0', 'no federation for a club-only payment');

select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000006f3', 2027, 'cs_c', 'pi_c', 9999, '2027-01-06', 3000, 0, 0, null, null),
  'recorded', 'a payment whose split does not add up is still recorded');
select is(
  (select coalesce(stripe_club_cents::text, '-') || '|' || stripe_amount_cents from public.membership_fees
    where user_id = '00000000-0000-0000-0000-0000000006f3' and year = 2027),
  '-|9999', '…with the total only');

select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_second', 'pi_second', 3000, null, 3000, 0, 0, null, null),
  'already_paid', 'a second payment for a paid fee is not recorded (the webhook refunds it)');

-- SEPA in flight.
select is(
  public.stripe_fee_session_event('00000000-0000-0000-0000-0000000006f4', 2027, 'cs_sepa', 'processing'),
  'ok', 'a SEPA payment is marked as processing');
select is(
  (select session_id || '|' || status from public.stripe_fee_sessions where user_id = '00000000-0000-0000-0000-0000000006f4' and year = 2027),
  'cs_sepa|processing', 'the member''s session is processing');
select is(
  public.stripe_fee_session_event('00000000-0000-0000-0000-0000000006f4', 2027, 'cs_other', 'release'),
  'ignored', 'releasing another session leaves the processing one');
select is(
  public.stripe_fee_session_event('00000000-0000-0000-0000-0000000006f4', 2027, 'cs_sepa', 'release'),
  'ok', 'a failed SEPA payment releases the session');
select is((select count(*)::int from public.stripe_fee_sessions where user_id = '00000000-0000-0000-0000-0000000006f4'), 0,
  'the member may pay again');
select is(
  public.stripe_fee_session_event('00000000-0000-0000-0000-0000000006f1', 2027, 'cs_late', 'processing'),
  'ignored', 'never processing once the fee is paid');
select throws_ok(
  $$select public.stripe_fee_session_event('00000000-0000-0000-0000-0000000006f4', 2027, 'cs_x', 'bogus')$$,
  'invalid event', 'unknown events are refused');

-- An admin's manual tick keeps working and counts the year's amount.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000006fa","role":"authenticated"}';
select public.set_fee('00000000-0000-0000-0000-0000000006f4', 2027, true, '2027-01-07', 'Efectiu');
select is(
  (select array_agg(amount_cents::int order by member_name) from public.treasury_fee_income()
    where fee_year = 2027 and user_id::text like '00000000-0000-0000-0000-0000000006f_'),
  array[3000 + 150, 3000, 3000, 3000],
  'treasury income: Stripe quota + handling (never the licence), the year''s amount otherwise');
select is(
  (select array_agg(coalesce(licence_federation || ' ' || licence_code || ' ' || licence_cents, '-') order by member_name)
     from public.treasury_fee_income() where fee_year = 2027 and user_id::text like '00000000-0000-0000-0000-0000000006f_'),
  array['fedme A 8155', '-', '-', '-'], 'the licence part collected online, per member');
select is(
  (select array_agg(coalesce(handling_cents, -1) order by member_name) from public.treasury_fee_income()
    where fee_year = 2027 and user_id::text like '00000000-0000-0000-0000-0000000006f_'),
  array[150, 0, -1, -1], 'the handling fee, when known');
select throws_ok(
  $$select public.record_stripe_fee('00000000-0000-0000-0000-0000000006f2', 2027, 'cs_x', null, 3000, null)$$,
  '42501', null, 'not even an admin records Stripe payments by hand');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000006f1","role":"authenticated"}';
select throws_ok($$select * from public.treasury_fee_income()$$, 'not allowed', 'members do not see the treasury');

select * from finish();
rollback;
