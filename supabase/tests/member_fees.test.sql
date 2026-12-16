begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixtures (fake users): admin (seeded email), two members and a plain user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000000f1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000000f2', 'bernat@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-0000000000f3', 'carla@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
 where id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2');

insert into public.membership_fees (user_id, year, paid_on, note) values
  ('00000000-0000-0000-0000-0000000000f1', 2026, '2026-01-10', 'Bizum'),
  ('00000000-0000-0000-0000-0000000000f2', 2026, '2026-02-01', '');
insert into public.membership_fee_years (year, amount_cents) values (2026, 4000);

select throws_ok(
  $$insert into public.membership_fees (user_id, year, paid_on) values ('00000000-0000-0000-0000-0000000000f1', 2026, '2026-03-01')$$,
  '23505', null, 'one fee row per member and year');

-- Anonymous
set local role anon;
select throws_ok($$select * from public.admin_member_list(2026)$$, '42501', null, 'anon cannot list members');
select throws_ok($$select public.set_fee('00000000-0000-0000-0000-0000000000f1', 2026, true)$$, '42501', null, 'anon cannot set fees');
select throws_ok($$select count(*) from public.membership_fee_years$$, '42501', null, 'anon cannot read fee amounts');

-- As member Anna
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select throws_ok($$select * from public.admin_member_list(2026)$$, 'not allowed', 'a member cannot list members with emails');
select throws_ok($$select public.set_fee('00000000-0000-0000-0000-0000000000f1', 2026, true)$$, 'not allowed', 'a member cannot mark a fee as paid');
select throws_ok($$select public.set_fee_year(2027, 5000)$$, 'not allowed', 'a member cannot set a year''s amount');
select is((select count(*)::int from public.membership_fees), 1, 'a member only sees their own fee rows');
select is((select note from public.membership_fees where year = 2026), 'Bizum', 'a member reads their own fee');
select is((select amount_cents from public.membership_fee_years where year = 2026), 4000, 'a member reads the year''s amount');
select throws_ok(
  $$insert into public.membership_fees (user_id, year, paid_on) values ('00000000-0000-0000-0000-0000000000f1', 2027, '2027-01-01')$$,
  '42501', null, 'a member cannot write fee rows directly');
select throws_ok(
  $$insert into public.membership_fee_years (year, amount_cents) values (2027, 0)$$,
  '42501', null, 'a member cannot write fee amounts directly');

-- As admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000fa","role":"authenticated"}';
select is(
  (select array_agg(email order by email) from public.admin_member_list(2026)),
  array['adria.rebollo@gmail.com', 'anna@test.cat', 'bernat@test.cat', 'carla@test.cat']::text[],
  'the admin sees every account with its email (plain users too: /admin/members has a tab for them)');
select is(
  (select fee_note from public.admin_member_list(2026) where id = '00000000-0000-0000-0000-0000000000f1'),
  'Bizum', 'the list carries the fee for the chosen year');
select is(
  (select count(*)::int from public.admin_member_list(2027) where fee_paid_on is not null),
  0, 'nobody has paid a year that has no fees yet');

select public.set_fee('00000000-0000-0000-0000-0000000000f1', 2027, true, '2027-01-05', 'Efectiu');
select is(
  (select paid_on from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000000f1' and year = 2027),
  '2027-01-05'::date, 'set_fee records a payment');
select public.set_fee('00000000-0000-0000-0000-0000000000f1', 2027, true, '2027-01-06');
select is(
  (select paid_on || '|' || note || '|' || recorded_by from public.membership_fees
    where user_id = '00000000-0000-0000-0000-0000000000f1' and year = 2027),
  '2027-01-06||00000000-0000-0000-0000-0000000000fa', 'set_fee updates the same row (upsert) and records who');
select public.set_fee('00000000-0000-0000-0000-0000000000f2', 2027, true);
select is(
  (select paid_on from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000000f2' and year = 2027),
  (now() at time zone 'Europe/Madrid')::date, 'the payment date defaults to Madrid today');
select public.set_fee('00000000-0000-0000-0000-0000000000f1', 2027, false);
select is(
  (select count(*)::int from public.membership_fees where user_id = '00000000-0000-0000-0000-0000000000f1' and year = 2027),
  0, 'unmarking deletes the payment');
select throws_ok($$select public.set_fee('00000000-0000-0000-0000-0000000000f3', 2026, true)$$, 'not a member', 'a plain user cannot have a fee');

select public.set_fee_year(2027, 4500);
select public.set_fee_year(2027, 5000);
select is((select amount_cents from public.membership_fee_years where year = 2027), 5000, 'set_fee_year opens a year and updates its amount');
select throws_ok($$select public.set_fee_year(2027, -1)$$, '23514', null, 'amounts cannot be negative');

select * from finish();
rollback;
