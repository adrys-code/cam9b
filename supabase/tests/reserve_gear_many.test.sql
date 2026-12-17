begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Fixtures: members A and B, plain user C; 2 ropes, 3 helmets, 1 archived stove.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000011', 'a@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-000000000012', 'b@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000013', 'c@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012');

insert into public.gear_items (id, name, category, total_qty) values
  ('00000000-0000-0000-0000-0000000000a1', 'Corda 60 m', 'climbing', 2),
  ('00000000-0000-0000-0000-0000000000a2', 'Casc', 'climbing', 3);
insert into public.gear_items (id, name, category, total_qty, archived) values
  ('00000000-0000-0000-0000-0000000000a3', 'Fogonet', 'other', 1, true);

create function pg_temp.d(n int) returns date language sql stable as
  $$ select (now() at time zone 'Europe/Madrid')::date + n $$;
grant execute on function pg_temp.d(int) to authenticated, anon;

-- Schema and grants: like reserve_gear, for signed-in users only.
select has_function('public', 'reserve_gear_many', array['jsonb', 'date', 'date'], 'reserve_gear_many exists');
select ok(has_function_privilege('authenticated', 'public.reserve_gear_many(jsonb, date, date)', 'execute'),
  'authenticated may call reserve_gear_many');
select ok(not has_function_privilege('anon', 'public.reserve_gear_many(jsonb, date, date)', 'execute'),
  'anon may not call reserve_gear_many');

-- 1. Only members.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a1","qty":1}]', pg_temp.d(1), pg_temp.d(2))$$,
  'not allowed', 'a non-member cannot reserve');

-- 2. A member reserves several items at once: one reservation per item, ids in the given order.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
create temp table booked as
  select public.reserve_gear_many(
    '[{"item":"00000000-0000-0000-0000-0000000000a2","qty":2},{"item":"00000000-0000-0000-0000-0000000000a1","qty":1}]',
    pg_temp.d(1), pg_temp.d(3)) as ids;
select is((select cardinality(ids) from booked), 2, 'returns one id per item');
select is(
  (select item_id from public.gear_reservations where id = (select ids[1] from booked)),
  '00000000-0000-0000-0000-0000000000a2'::uuid, 'the first id is the first item''s reservation');
select is(
  (select qty from public.gear_reservations where id = (select ids[1] from booked)), 2, 'with its quantity');
select is(
  (select item_id from public.gear_reservations where id = (select ids[2] from booked)),
  '00000000-0000-0000-0000-0000000000a1'::uuid, 'the second id is the second item''s reservation');
select is(
  (select count(*)::int from public.gear_reservations
    where id in (select unnest(ids) from booked) and user_id = '00000000-0000-0000-0000-000000000011'
      and status = 'reserved' and pickup_date = pg_temp.d(1) and return_date = pg_temp.d(3)),
  2, 'both reserved by the caller for the range');

-- 3. All or nothing: one line short of units and nothing is reserved.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select throws_ok(
  $$select public.reserve_gear_many(
    '[{"item":"00000000-0000-0000-0000-0000000000a2","qty":1},{"item":"00000000-0000-0000-0000-0000000000a1","qty":2}]',
    pg_temp.d(2), pg_temp.d(2))$$,
  'not enough', 'one line without enough units fails the booking');
select is(
  (select count(*)::int from public.gear_reservations where user_id = '00000000-0000-0000-0000-000000000012'),
  0, 'and the other line was not reserved either');

-- 4. The same item twice counts as the sum.
select throws_ok(
  $$select public.reserve_gear_many(
    '[{"item":"00000000-0000-0000-0000-0000000000a1","qty":1},{"item":"00000000-0000-0000-0000-0000000000a1","qty":1}]',
    pg_temp.d(2), pg_temp.d(2))$$,
  'not enough', 'a repeated item adds up its quantities');
select is(
  (select cardinality(public.reserve_gear_many(
    '[{"item":"00000000-0000-0000-0000-0000000000a1","qty":1},{"item":"00000000-0000-0000-0000-0000000000a1","qty":1}]',
    pg_temp.d(10), pg_temp.d(10)))),
  1, 'a repeated item makes one reservation');
select is(
  (select qty from public.gear_reservations
    where user_id = '00000000-0000-0000-0000-000000000012' and pickup_date = pg_temp.d(10)),
  2, 'with the summed quantity');

-- 5. The checks of reserve_gear.
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a3","qty":1}]', pg_temp.d(1), pg_temp.d(2))$$,
  'archived', 'an archived item cannot be reserved');
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a9","qty":1}]', pg_temp.d(1), pg_temp.d(2))$$,
  'not allowed', 'an unknown item is not allowed');
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a2","qty":1}]', pg_temp.d(-1), pg_temp.d(2))$$,
  'invalid dates', 'no pickup in the past');
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a2","qty":1}]', pg_temp.d(3), pg_temp.d(2))$$,
  'invalid dates', 'no return before the pickup');
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a2","qty":0}]', pg_temp.d(1), pg_temp.d(2))$$,
  'invalid quantity', 'a quantity below 1 is refused');
select throws_ok(
  $$select public.reserve_gear_many('[{"item":"00000000-0000-0000-0000-0000000000a2"}]', pg_temp.d(1), pg_temp.d(2))$$,
  'invalid quantity', 'a line without a quantity is refused');
select throws_ok(
  $$select public.reserve_gear_many('[]', pg_temp.d(1), pg_temp.d(2))$$,
  'invalid quantity', 'an empty booking is refused');
select throws_ok(
  $$select public.reserve_gear_many('{"item":"00000000-0000-0000-0000-0000000000a2","qty":1}', pg_temp.d(1), pg_temp.d(2))$$,
  'invalid quantity', 'a booking that is not a list is refused');

select * from finish();
rollback;
