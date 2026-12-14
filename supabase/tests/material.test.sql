begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- Fixtures: admin, members A and B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000010', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000011', 'a@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-000000000012', 'b@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000013', 'c@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012');

-- Items (as the test superuser): 2 ropes, 3 helmets, 1 archived stove.
insert into public.gear_items (id, name, category, total_qty) values
  ('00000000-0000-0000-0000-0000000000a1', 'Corda 60 m', 'rope', 2),
  ('00000000-0000-0000-0000-0000000000a2', 'Casc', 'protection', 3);
insert into public.gear_items (id, name, category, total_qty, archived) values
  ('00000000-0000-0000-0000-0000000000a3', 'Fogonet', 'camping', 1, true);

-- One helmet picked up long ago and never returned (overdue): it keeps occupying until returned.
insert into public.gear_reservations (id, item_id, user_id, qty, pickup_date, return_date, status, picked_up_at) values
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000a2',
   '00000000-0000-0000-0000-000000000012', 1,
   (now() at time zone 'Europe/Madrid')::date - 10, (now() at time zone 'Europe/Madrid')::date - 5,
   'picked_up', now() - interval '10 days');

-- Day offsets are relative to today in Madrid, as in the functions.
create function pg_temp.d(n int) returns date language sql stable as
  $$ select (now() at time zone 'Europe/Madrid')::date + n $$;
grant execute on function pg_temp.d(int) to authenticated, anon;

-- Schema.
select has_table('public', 'gear_items', 'gear_items exists');
select has_table('public', 'gear_reservations', 'gear_reservations exists');
select throws_ok(
  $$insert into public.gear_items (name, total_qty) values ('  ', 1)$$,
  '23514', null, 'an item needs a name');
select throws_ok(
  $$insert into public.gear_items (name, total_qty) values ('Res', 0)$$,
  '23514', null, 'an item needs at least one unit');

-- 1. Anon and non-members do not see the inventory.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.gear_items), 0, 'anon does not see the inventory');
select throws_ok($$select * from public.gear_availability(pg_temp.d(1), pg_temp.d(2))$$,
  '42501', null, 'anon cannot call gear_availability');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is((select count(*)::int from public.gear_items), 0, 'a non-member does not see the inventory');
select is((select count(*)::int from public.gear_availability(pg_temp.d(1), pg_temp.d(2))), 0,
  'a non-member gets no availability');
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a1', 1, pg_temp.d(1), pg_temp.d(2))$$,
  'not allowed', 'a non-member cannot reserve');

-- 2. Members see the inventory but cannot edit it.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select is((select count(*)::int from public.gear_items), 3, 'a member sees the inventory');
select throws_ok($$insert into public.gear_items (name, total_qty) values ('Meva', 1)$$,
  '42501', null, 'a member cannot create items');
update public.gear_items set total_qty = 99 where id = '00000000-0000-0000-0000-0000000000a1';
select is((select total_qty from public.gear_items where id = '00000000-0000-0000-0000-0000000000a1'), 2,
  'a member cannot edit items');

-- 3. Availability: the overdue helmet occupies today and the future; archived items are left out.
select is((select array_agg(item_id order by item_id) from public.gear_availability(pg_temp.d(1), pg_temp.d(3))),
  array['00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2']::uuid[],
  'availability lists only items that are not archived');
select is((select available from public.gear_availability(pg_temp.d(0), pg_temp.d(1))
            where item_id = '00000000-0000-0000-0000-0000000000a2'), 2,
  'gear picked up and not returned after its date still occupies a range that includes today');
select is((select available from public.gear_availability(pg_temp.d(30), pg_temp.d(31))
            where item_id = '00000000-0000-0000-0000-0000000000a2'), 2,
  'overdue gear keeps occupying later dates until returned');

-- 4. Reserving.
select lives_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a1', 1, pg_temp.d(1), pg_temp.d(3))$$,
  'a member reserves one rope');
select is((select count(*)::int from public.gear_reservations
            where item_id = '00000000-0000-0000-0000-0000000000a1' and status = 'reserved'
              and user_id = '00000000-0000-0000-0000-000000000011'), 1,
  'the reservation belongs to the member and starts reserved');
select is((select available from public.gear_availability(pg_temp.d(2), pg_temp.d(2))
            where item_id = '00000000-0000-0000-0000-0000000000a1'), 1, 'one rope left on an overlapping day');
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a1', 2, pg_temp.d(3), pg_temp.d(5))$$,
  'not enough', 'a reservation that exceeds the free units fails');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select lives_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a1', 1, pg_temp.d(2), pg_temp.d(4))$$,
  'overlapping reservations add up while they fit');
select is((select available from public.gear_availability(pg_temp.d(2), pg_temp.d(3))
            where item_id = '00000000-0000-0000-0000-0000000000a1'), 0, 'overlapping reservations add up');
select is((select available from public.gear_availability(pg_temp.d(5), pg_temp.d(9))
            where item_id = '00000000-0000-0000-0000-0000000000a1'), 2,
  'reservations that do not overlap do not count');
select lives_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a1', 2, pg_temp.d(5), pg_temp.d(9))$$,
  'both ropes can be reserved on free dates');
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a2', 3, pg_temp.d(0), pg_temp.d(1))$$,
  'not enough', 'the overdue helmet blocks a reservation of every unit');

-- 5. Invalid input.
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a2', 1, pg_temp.d(-1), pg_temp.d(2))$$,
  'invalid dates', 'pickup in the past is rejected');
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a2', 1, pg_temp.d(5), pg_temp.d(4))$$,
  'invalid dates', 'return before pickup is rejected');
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a2', 0, pg_temp.d(1), pg_temp.d(2))$$,
  'invalid quantity', 'a quantity below one is rejected');
select throws_ok(
  $$select public.reserve_gear('00000000-0000-0000-0000-0000000000a3', 1, pg_temp.d(1), pg_temp.d(2))$$,
  'archived', 'archived items cannot be reserved');

-- 6. Privacy: B sees only their own reservations and no reminder bookkeeping.
select is((select count(*)::int from public.gear_reservations), 3, 'a member only sees their own reservations');
select throws_ok($$select last_reminded_at from public.gear_reservations$$,
  '42501', null, 'members cannot read last_reminded_at');
select throws_ok(
  $$insert into public.gear_reservations (item_id, user_id, qty, pickup_date, return_date)
    values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000012', 1, pg_temp.d(1), pg_temp.d(1))$$,
  '42501', null, 'reservations cannot be written directly');

-- 7. Transitions. Ids of A's reservations, readable by the test roles.
reset role;
create temp table a_res (n int, id uuid);
grant select, insert on a_res to authenticated;
insert into a_res select 1, id from public.gear_reservations where user_id = '00000000-0000-0000-0000-000000000011';
set local role authenticated;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select throws_ok($$select public.pick_up_gear((select id from a_res where n = 1))$$,
  'not allowed', 'another member cannot pick up my reservation');
select throws_ok($$select public.cancel_gear((select id from a_res where n = 1))$$,
  'not allowed', 'another member cannot cancel my reservation');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
insert into a_res select 2, public.reserve_gear('00000000-0000-0000-0000-0000000000a2', 1, pg_temp.d(0), pg_temp.d(0));
select lives_ok($$select public.pick_up_gear((select id from a_res where n = 1))$$, 'the owner picks up');
select is((select status::text from public.gear_reservations where id = (select id from a_res where n = 1)),
  'picked_up', 'the reservation is now picked up');
select throws_ok($$select public.pick_up_gear((select id from a_res where n = 1))$$,
  'invalid state', 'it cannot be picked up twice');
select throws_ok($$select public.cancel_gear((select id from a_res where n = 1))$$,
  'invalid state', 'picked-up gear cannot be cancelled');
select lives_ok($$select public.return_gear((select id from a_res where n = 1), '  Corda pelada  ')$$,
  'the owner returns it with an incident');
select is((select incident || '|' || (returned_at is not null)::text from public.gear_reservations
            where id = (select id from a_res where n = 1)),
  'Corda pelada|true', 'the incident is trimmed and the return time saved');
select throws_ok($$select public.return_gear((select id from a_res where n = 1), null)$$,
  'invalid state', 'returned gear cannot be returned again');

select lives_ok($$select public.cancel_gear((select id from a_res where n = 2))$$, 'a reservation is cancelled');
select throws_ok($$select public.pick_up_gear((select id from a_res where n = 2))$$,
  'invalid state', 'cancelled gear cannot be picked up');

-- 8. Admin: sees every reservation, acts on others', manages items.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000010","role":"authenticated"}';
select is((select count(*)::int from public.gear_reservations), 5, 'the admin sees every reservation');
select lives_ok($$select public.return_gear('00000000-0000-0000-0000-0000000000b9', '')$$,
  'the admin returns a member''s overdue gear');
select is((select incident from public.gear_reservations where id = '00000000-0000-0000-0000-0000000000b9'),
  null, 'an empty incident is stored as null');
select is((select available from public.gear_availability(pg_temp.d(30), pg_temp.d(31))
            where item_id = '00000000-0000-0000-0000-0000000000a2'), 3,
  'once returned, overdue gear frees later dates again');
select lives_ok($$insert into public.gear_items (name, category, total_qty) values ('Piolet', 'snow', 4)$$,
  'the admin creates items');

select * from finish();
rollback;
