begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Fixtures: the only admin (seeded email), two members and a plain user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000ea', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000000e1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000000e2', 'bernat@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-0000000000e3', 'carla@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
 where id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2');
-- Carla asked to join: making her a soci from her page answers that request too.
insert into public.membership_requests (user_id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000000e3', 'Carla Usuària', '600000003');
insert into public.membership_fees (user_id, year, paid_on, note) values
  ('00000000-0000-0000-0000-0000000000e1', 2026, '2026-01-10', 'Bizum');

-- 1-4. Anonymous
set local role anon;
select throws_ok($$select * from public.admin_get_member('00000000-0000-0000-0000-0000000000e1', 2026)$$,
  '42501', null, 'anon cannot read a member');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', 'X', 'ca', false, 'member')$$,
  '42501', null, 'anon cannot edit a member');
select throws_ok($$select public.admin_set_avatar('00000000-0000-0000-0000-0000000000e1', null)$$,
  '42501', null, 'anon cannot change a photo');
select throws_ok($$insert into storage.objects (bucket_id, name) values
    ('avatars', '00000000-0000-0000-0000-0000000000e1/avatar.jpg')$$,
  '42501', null, 'anon cannot upload a photo');

-- 5-10. As member Anna
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select throws_ok($$select * from public.admin_get_member('00000000-0000-0000-0000-0000000000e2', 2026)$$,
  'not allowed', 'a member cannot read another member through the admin RPC');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e2', 'X', 'ca', false, 'member')$$,
  'not allowed', 'a member cannot edit another member');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', 'Anna', 'ca', false, 'admin')$$,
  'not allowed', 'a member cannot make themselves admin');
select throws_ok($$select public.admin_set_avatar('00000000-0000-0000-0000-0000000000e2', null)$$,
  'not allowed', 'a member cannot change another member''s photo');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values
    ('avatars', '00000000-0000-0000-0000-0000000000e2/avatar.jpg', '00000000-0000-0000-0000-0000000000e1')$$,
  '42501', null, 'a member cannot upload into another member''s folder');
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values
    ('avatars', '00000000-0000-0000-0000-0000000000e1/avatar.jpg', '00000000-0000-0000-0000-0000000000e1')$$,
  'a member still uploads into their own folder');

-- 11-29. As the admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ea","role":"authenticated"}';
select is(
  (select email || '|' || full_name || '|' || role || '|' || fee_note
     from public.admin_get_member('00000000-0000-0000-0000-0000000000e1', 2026)),
  'anna@test.cat|Anna Sòcia|member|Bizum', 'the admin reads a member with email, role and the year''s fee');
select is(
  (select role::text from public.admin_get_member('00000000-0000-0000-0000-0000000000e3', 2026)),
  'user', 'the admin also reads plain users');

select lives_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', '  Anna Puig  ', 'es', true,
    'member', '600 111 222', 'FEEC-1', '2027-12-31')$$, 'the admin edits another member');
select is(
  (select full_name || '|' || phone || '|' || language || '|' || is_federated || '|' || licence_number || '|' || licence_expires_on
     from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  'Anna Puig|600 111 222|es|true|FEEC-1|2027-12-31', 'every profile field is saved (name trimmed)');

select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', 'Anna Puig', 'ca', false, 'member', '', 'FEEC-1', '2027-12-31');
select is(
  (select coalesce(phone, '∅') || '|' || coalesce(licence_number, '∅') || '|' || coalesce(licence_expires_on::text, '∅')
     from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  '∅|∅|∅', 'an empty phone is cleared and licence data is dropped when not federated');

select public.admin_update_profile('00000000-0000-0000-0000-0000000000e2', 'Bernat Soci', 'ca', false, 'admin');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'), 'admin',
  'the admin promotes a member to admin');
select public.admin_update_profile('00000000-0000-0000-0000-0000000000e2', 'Bernat Soci', 'ca', false, 'user');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'), 'user',
  'the admin demotes another admin (not the last one) to plain user');
select public.admin_update_profile('00000000-0000-0000-0000-0000000000e3', 'Carla Usuària', 'ca', false, 'member');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000e3'), 'member',
  'the admin turns a plain user into a member');
select is((select status::text from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000000e3'), 'approved',
  'and her pending request to join is approved with it (as admin_set_role does)');

select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000ea', 'Admin', 'ca', false, 'member')$$,
  'last admin', 'the last admin cannot demote themselves');
select lives_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000ea', 'Admin Club', 'ca', false, 'admin')$$,
  'the last admin can still edit their own data');

select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', '   ', 'ca', false, 'member')$$,
  'invalid profile: name', 'the name is required');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', 'Anna', 'ca', false, 'member', 'abc')$$,
  'invalid profile: phone', 'the phone must look like a phone');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', 'Anna', 'en', false, 'member')$$,
  'invalid profile: language', 'only ca or es');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000e1', 'Anna', 'ca', true, 'member')$$,
  'invalid profile: licence date', 'a federated member needs a licence expiry date');
select throws_ok($$select public.admin_update_profile('00000000-0000-0000-0000-0000000000ff', 'Ningú', 'ca', false, 'member')$$,
  'member not found', 'unknown users are rejected');

-- Photos: admins write any member's folder and point the profile at it.
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values
    ('avatars', '00000000-0000-0000-0000-0000000000e2/avatar.jpg', '00000000-0000-0000-0000-0000000000ea')$$,
  'the admin uploads a photo into another member''s folder');
select public.admin_set_avatar('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e2/avatar.jpg');
select is((select avatar_path from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'),
  '00000000-0000-0000-0000-0000000000e2/avatar.jpg', 'the admin sets the member''s photo');
select throws_ok($$select public.admin_set_avatar('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e1/avatar.jpg')$$,
  'invalid profile: avatar path', 'the photo must be in that member''s own folder');
-- The Storage API deletes rows under RLS; this setting only lifts storage's guard against direct SQL deletes.
set local storage.allow_delete_query = 'true';
select lives_ok($$delete from storage.objects where bucket_id = 'avatars' and name = '00000000-0000-0000-0000-0000000000e2/avatar.jpg'$$,
  'the admin deletes another member''s photo');
-- No path (the client omits it) clears the photo.
select public.admin_set_avatar('00000000-0000-0000-0000-0000000000e2');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars' and name like '00000000-0000-0000-0000-0000000000e2/%')
    || '|' || coalesce((select avatar_path from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'), '∅'),
  '0|∅', 'the admin removes the photo and clears it from the profile');

select * from finish();
rollback;
