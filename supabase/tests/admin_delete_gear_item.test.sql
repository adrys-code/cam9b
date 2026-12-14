begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Fixtures: the admin (seeded email), a member and a plain user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000da', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000000d1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000000d2', 'carla@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-0000000000d1';

-- Items: an active rope, an archived helmet with only closed history (and a photo), an archived
-- stove still picked up, and an archived tent still reserved. Another item shares the tent's photo.
insert into public.gear_items (id, name, category, total_qty, archived, photo_path) values
  ('00000000-0000-0000-0000-0000000000c1', 'Corda 60 m', 'rope', 2, false, null),
  ('00000000-0000-0000-0000-0000000000c2', 'Casc', 'protection', 4, true, 'admin/casc.jpg'),
  ('00000000-0000-0000-0000-0000000000c3', 'Fogonet', 'camping', 1, true, null),
  ('00000000-0000-0000-0000-0000000000c4', 'Tenda', 'camping', 1, true, 'admin/shared.jpg'),
  ('00000000-0000-0000-0000-0000000000c5', 'Tenda 2', 'camping', 1, true, 'admin/shared.jpg');
insert into public.gear_reservations (item_id, user_id, qty, pickup_date, return_date, status) values
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1', 1, '2026-01-10', '2026-01-12', 'returned'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1', 2, '2026-02-10', '2026-02-12', 'cancelled'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000d1', 1, '2026-03-10', '2026-03-12', 'returned'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000d1', 1, '2026-04-10', '2026-04-12', 'picked_up'),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000d1', 1, '2099-04-10', '2099-04-12', 'reserved'),
  ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000d1', 1, '2026-05-10', '2026-05-12', 'returned');

-- 1. Anonymous
set local role anon;
select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'anon cannot delete an item');

-- 2-3. As a member, and as a plain user
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c2')$$,
  '42501', 'not allowed', 'a member cannot delete an item');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}';
select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c2')$$,
  '42501', 'not allowed', 'a plain user cannot delete an item');

-- 4-17. As the admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000da","role":"authenticated"}';
select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c1')$$,
  'not archived', 'an item that is not archived cannot be deleted');
select is((select count(*)::int from public.gear_items where id = '00000000-0000-0000-0000-0000000000c1'), 1,
  'the active item is still there');

select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c3')$$,
  'open reservations', 'an archived item still picked up cannot be deleted');
select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c4')$$,
  'open reservations', 'an archived item still reserved cannot be deleted');
select is(
  (select count(*)::int from public.gear_reservations
    where item_id in ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c4')), 3,
  'a refused delete keeps the reservations');
select is(
  (select count(*)::int from public.gear_items
    where id in ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c4')), 2,
  'a refused delete keeps the items');

select throws_ok($$select public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000ff')$$,
  'not found', 'an unknown item is reported');

select is(public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c2'), 'admin/casc.jpg',
  'the admin deletes an archived item and gets its photo path back');
select is((select count(*)::int from public.gear_items where id = '00000000-0000-0000-0000-0000000000c2'), 0,
  'the item is gone');
select is((select count(*)::int from public.gear_reservations where item_id = '00000000-0000-0000-0000-0000000000c2'), 0,
  'its reservation history is gone with it');
select is((select count(*)::int from public.gear_reservations), 4, 'other items keep their reservations');

select is(public.admin_delete_gear_item('00000000-0000-0000-0000-0000000000c5'), null,
  'a photo another item still uses is not returned for removal');
select is((select count(*)::int from public.gear_items where id = '00000000-0000-0000-0000-0000000000c5'), 0,
  'the item with the shared photo is gone too');

reset role;
select function_privs_are('public', 'admin_delete_gear_item', array['uuid'], 'anon', array[]::text[],
  'anon has no execute grant');

select * from finish();
rollback;
