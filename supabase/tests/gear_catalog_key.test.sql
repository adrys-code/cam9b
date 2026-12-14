begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select has_column('public', 'gear_items', 'catalog_key', 'gear_items.catalog_key exists');
select col_is_null('public', 'gear_items', 'catalog_key', 'catalog_key is optional');
select col_is_unique('public', 'gear_items', 'catalog_key', 'catalog_key is unique');

-- Fixtures: admin, member.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000041', 'gk-admin@test.cat', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000042', 'gk-member@test.cat', '{"full_name":"Sòcia"}', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000041';
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000042';
insert into public.gear_items (id, name, category, total_qty) values
  ('00000000-0000-0000-0000-0000000000c1', 'Piolet', 'snow', 10),
  ('00000000-0000-0000-0000-0000000000c2', 'Piolet tècnic', 'snow', 2),
  ('00000000-0000-0000-0000-0000000000c3', 'Fogonet', 'camping', 1);

select throws_ok($$update public.gear_items set catalog_key = 'ice axe' where id = '00000000-0000-0000-0000-0000000000c3'$$,
  '23514', null, 'a catalog key is a plain identifier');

set local role authenticated;

-- A member cannot link items (the update policy is admin-only: no rows change).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000042","role":"authenticated"}';
update public.gear_items set catalog_key = 'iceAxe' where id = '00000000-0000-0000-0000-0000000000c1';
select is((select catalog_key from public.gear_items where id = '00000000-0000-0000-0000-0000000000c1'), null,
  'a member cannot set a catalog key');
select is((select count(*)::int from public.gear_items where catalog_key is null), 3,
  'members read the column with the items');

-- The admin links one item; a second item with the same key is refused.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000041","role":"authenticated"}';
update public.gear_items set catalog_key = 'iceAxe' where id = '00000000-0000-0000-0000-0000000000c1';
select is((select catalog_key from public.gear_items where id = '00000000-0000-0000-0000-0000000000c1'), 'iceAxe',
  'the admin links an item to a catalog key');
select throws_ok($$update public.gear_items set catalog_key = 'iceAxe' where id = '00000000-0000-0000-0000-0000000000c2'$$,
  '23505', null, 'two items cannot share a catalog key');

reset role;
select * from finish();
rollback;
