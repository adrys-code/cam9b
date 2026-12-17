begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Fixtures (fake users): admin (seeded email), two members and a plain user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000005fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000005f1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000005f2', 'bernat@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-0000000005f3', 'carla@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
 where id in ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-0000000005f2');
insert into public.membership_fee_years (year, amount_cents) values (2027, 3000) on conflict (year) do nothing;

select is((select handling_fee_cents from public.payment_settings), 0, 'the handling fee starts at 0');

-- Anonymous: nothing.
set local role anon;
select throws_ok($$select handling_fee_cents from public.payment_settings$$, '42501', null, 'anon cannot read payment settings');
select throws_ok($$select public.set_handling_fee(100)$$, '42501', null, 'anon cannot set the handling fee');
select throws_ok(
  $$select public.record_stripe_fee('00000000-0000-0000-0000-0000000005f1', 2027, 'cs_x', null, 3000, null)$$,
  '42501', null, 'anon cannot record a Stripe payment');

-- A member: cannot record payments or touch the handling fee.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000005f1","role":"authenticated"}';
select throws_ok(
  $$select public.record_stripe_fee('00000000-0000-0000-0000-0000000005f1', 2027, 'cs_x', null, 3000, null)$$,
  '42501', null, 'a member cannot record their own payment');
select throws_ok($$select public.set_handling_fee(100)$$, 'not allowed', 'a member cannot set the handling fee');
select is((select count(*)::int from public.payment_settings), 0, 'a member does not see the payment settings');
select throws_ok(
  $$update public.membership_fees set stripe_session_id = 'cs_fake' where user_id = '00000000-0000-0000-0000-0000000005f1'$$,
  '42501', null, 'a member cannot write Stripe ids');

-- The webhook (service role).
reset role;
set local role service_role;
select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000005f1', 2027, 'cs_test_a', 'pi_a', 3500, '2027-01-04'),
  'recorded', 'a Stripe payment is recorded');
select is(
  (select paid_on || '|' || note || '|' || stripe_session_id || '|' || stripe_payment_intent || '|' || stripe_amount_cents
     from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000005f1' and year = 2027),
  '2027-01-04|Stripe|cs_test_a|pi_a|3500', 'it is the member''s fee row for that year, with the Stripe ids');
select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000005f1', 2027, 'cs_test_a', 'pi_a', 3500, '2027-01-05'),
  'duplicate', 'a retried webhook for the same session changes nothing');
select is(
  (select count(*)::int from public.membership_fees where stripe_session_id = 'cs_test_a'), 1, 'still one row for the session');
select is(
  (select paid_on from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000005f1' and year = 2027),
  '2027-01-04'::date, 'the retry does not move the payment date');
select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000005f1', 2027, 'cs_test_b', 'pi_b', 3500, null),
  'already_paid', 'a second session for a paid fee is not recorded over it');
select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000005f3', 2027, 'cs_test_c', 'pi_c', 3000, null),
  'not_member', 'a plain user cannot get a fee');
select is((select count(*)::int from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000005f3'), 0, 'nothing recorded for them');

-- A manual tick is never overwritten by Stripe.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000005fa","role":"authenticated"}';
select public.set_fee('00000000-0000-0000-0000-0000000005f2', 2027, true, '2027-01-02', 'Efectiu');
reset role;
set local role service_role;
select is(
  public.record_stripe_fee('00000000-0000-0000-0000-0000000005f2', 2027, 'cs_test_d', 'pi_d', 3000, null),
  'already_paid', 'a fee ticked by an admin is already paid');
select is(
  (select note || '|' || coalesce(stripe_session_id, '-') from public.membership_fees
    where user_id = '00000000-0000-0000-0000-0000000005f2' and year = 2027),
  'Efectiu|-', 'the manual tick stays as it was');

-- The admin: sees which fees came via Stripe and sets the handling fee.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000005fa","role":"authenticated"}';
select is(
  (select array_agg(fee_via_stripe order by email) from public.admin_member_list(2027)
    where email in ('anna@test.cat', 'bernat@test.cat', 'carla@test.cat')),
  array[true, false, false], 'admin_member_list says which fee was paid via Stripe');
select is(
  (select array_agg(via_stripe order by member_name) from public.treasury_fee_income()
    where fee_year = 2027 and user_id in ('00000000-0000-0000-0000-0000000005f1', '00000000-0000-0000-0000-0000000005f2')),
  array[true, false], 'treasury_fee_income says which fee was paid via Stripe');
select public.set_handling_fee(150);
select is((select handling_fee_cents from public.payment_settings), 150, 'the admin sets the handling fee');
select throws_ok($$select public.set_handling_fee(-1)$$, 'invalid handling fee', 'the handling fee cannot be negative');
select throws_ok($$select public.set_handling_fee(10001)$$, 'invalid handling fee', 'the handling fee has a sane maximum');
select throws_ok(
  $$select public.record_stripe_fee('00000000-0000-0000-0000-0000000005f2', 2027, 'cs_x', null, 3000, null)$$,
  '42501', null, 'not even an admin records Stripe payments by hand');

select * from finish();
rollback;
