begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixtures (fake users): admin (seeded email) and a member.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000007fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000007f1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-0000000007f1';
delete from public.membership_fee_years where year >= 2026;

-- The migration seeds the code's catalogue (2027 only: there never were prices for 2026).
select is(
  (select jsonb_object_agg(federation || ':' || code, cents) from public.licence_prices where year = 2027),
  '{"feec:A": 6605, "feec:B": 8090, "feec:C": 13520, "feec:D": 20320, "feec:E": 118815,
    "fedme:A": 8155, "fedme:B": 9640, "fedme:C": 15070, "fedme:D": 21870, "fedme:E": 120365}'::jsonb,
  '2027 licence prices are seeded from the old catalogue');
select is((select count(*)::int from public.licence_prices where year < 2027), 0, 'no prices before 2027');
select throws_ok(
  $$insert into public.licence_prices (year, federation, code, cents) values (2030, 'other', 'A', 1)$$,
  '23514', null, 'only FEEC and FEDME');
select throws_ok(
  $$insert into public.licence_prices (year, federation, code, cents) values (2030, 'feec', 'Z', 1)$$,
  '23514', null, 'only codes A to E');
select throws_ok(
  $$insert into public.licence_prices (year, federation, code, cents) values (2030, 'feec', 'A', -1)$$,
  '23514', null, 'no negative prices');

-- Anonymous
set local role anon;
select throws_ok($$select count(*) from public.licence_prices$$, '42501', null, 'anon cannot read licence prices');
select throws_ok($$select public.set_licence_prices(2027, '{}'::jsonb)$$, '42501', null, 'anon cannot set licence prices');

-- As member Anna: reads every price (the form shows them), writes nothing.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated"}';
select is((select count(*)::int from public.licence_prices where year = 2027), 10, 'a member reads the year''s prices');
select throws_ok(
  $$select public.set_licence_prices(2027, '{"feec":{"A":1,"B":1,"C":1,"D":1,"E":1},"fedme":{"A":1,"B":1,"C":1,"D":1,"E":1}}'::jsonb)$$,
  'not allowed', 'a member cannot set licence prices');
select throws_ok(
  $$update public.licence_prices set cents = 1$$,
  '42501', null, 'a member cannot write prices directly');

-- As admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000007fa","role":"authenticated"}';
select throws_ok(
  $$update public.licence_prices set cents = 1$$,
  '42501', null, 'not even an admin writes prices directly: only through set_licence_prices');

-- Opening a year copies the newest earlier prices; re-saving its amount keeps the edited ones.
select public.set_fee_year(2026, 2700);
select is((select count(*)::int from public.licence_prices where year = 2026), 0, 'opening a year with no earlier prices copies nothing');
select public.set_fee_year(2027, 3000);
select is((select cents from public.licence_prices where year = 2027 and federation = 'feec' and code = 'B'), 8090, 'an already priced year keeps its prices');
select public.set_fee_year(2028, 3200);
select is(
  (select jsonb_object_agg(federation || ':' || code, cents) from public.licence_prices where year = 2028),
  (select jsonb_object_agg(federation || ':' || code, cents) from public.licence_prices where year = 2027),
  'opening 2028 copies 2027''s licence prices');

select public.set_licence_prices(2028,
  '{"feec":{"A":7000,"B":8500,"C":14000,"D":21000,"E":120000},"fedme":{"A":8600,"B":10000,"C":15500,"D":22500,"E":121500}}'::jsonb);
select is((select cents from public.licence_prices where year = 2028 and federation = 'fedme' and code = 'E'), 121500, 'the admin sets a year''s prices');
select is((select cents from public.licence_prices where year = 2027 and federation = 'fedme' and code = 'E'), 120365, 'other years are untouched');
select public.set_fee_year(2028, 3300);
select is((select cents from public.licence_prices where year = 2028 and federation = 'feec' and code = 'A'), 7000, 're-saving the year''s amount keeps the edited prices');
select is((select amount_cents from public.membership_fee_years where year = 2028), 3300, '…and saves the amount');

select throws_ok(
  $$select public.set_licence_prices(2031, '{"feec":{"A":1,"B":1,"C":1,"D":1,"E":1},"fedme":{"A":1,"B":1,"C":1,"D":1,"E":1}}'::jsonb)$$,
  'year not open', 'prices only for a year opened in Tresoreria');
select throws_ok(
  $$select public.set_licence_prices(2028, '{"feec":{"A":1,"B":1,"C":1,"D":1},"fedme":{"A":1,"B":1,"C":1,"D":1,"E":1}}'::jsonb)$$,
  'bad prices', 'every federation and code is required');
select throws_ok(
  $$select public.set_licence_prices(2028, '{"feec":{"A":-1,"B":1,"C":1,"D":1,"E":1},"fedme":{"A":1,"B":1,"C":1,"D":1,"E":1}}'::jsonb)$$,
  'bad prices', 'no negative or non-integer prices');
select is((select cents from public.licence_prices where year = 2028 and federation = 'feec' and code = 'A'), 7000, 'a refused save changes nothing');

select * from finish();
rollback;
