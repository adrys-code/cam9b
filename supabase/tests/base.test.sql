begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- Fixtures: admin (seeded email), a member and a plain user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'adria.rebollo@gmail.com', '{"full_name":"Adrià"}', now()),
  ('00000000-0000-0000-0000-00000000000b', 'member@test.cat', '{"full_name":"Marta Soci"}', now()),
  ('00000000-0000-0000-0000-00000000000c', 'user@test.cat', '{"full_name":"Pere Usuari"}', now());

select is(
  (select role::text from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'admin', 'the seeded admin email gets the admin role on signup');
select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000c'),
  'Pere Usuari', 'signup creates a profile with the full name from metadata');

update public.profiles set role = 'member', phone = '600111222' where id = '00000000-0000-0000-0000-00000000000b';
update public.profiles set phone = '600333444' where id = '00000000-0000-0000-0000-00000000000c';

-- As plain user
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';

select is((select count(*)::int from public.profiles), 1, 'a user only sees their own profile');
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000c'$$,
  '42501', null, 'a user cannot change their own role');
select lives_ok(
  $$update public.profiles set full_name = 'Pere Nou' where id = '00000000-0000-0000-0000-00000000000c'$$,
  'a user can edit their own name');
select is((select count(*)::int from public.member_directory), 0, 'a non-member cannot read the member directory');
select lives_ok(
  $$insert into public.membership_requests (user_id, full_name, phone, is_federated, motivation)
    values ('00000000-0000-0000-0000-00000000000c', 'Pere', '600333444', false, 'M''agrada la muntanya')$$,
  'a user can submit a membership request');
select throws_ok(
  $$insert into public.membership_requests (user_id, full_name, phone, is_federated, motivation)
    values ('00000000-0000-0000-0000-00000000000c', 'Pere', '600333444', false, 'again')$$,
  '23505', null, 'only one pending request per user');
select throws_ok(
  $$select public.approve_membership((select id from public.membership_requests limit 1))$$,
  'not authorized', 'a non-admin cannot approve requests');

-- As member
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select is((select count(*)::int from public.member_directory), 2, 'a member sees the member directory (member + admin)');
select is((select count(*)::int from public.profiles where phone is not null), 1, 'a member does not see other people''s phones');

-- As admin
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 3, 'the admin sees every profile');
select public.approve_membership((select id from public.membership_requests where user_id = '00000000-0000-0000-0000-00000000000c'));
reset role;
select is(
  (select role::text from public.profiles where id = '00000000-0000-0000-0000-00000000000c'),
  'member', 'approving a request makes the requester a member');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$select public.set_admin('00000000-0000-0000-0000-00000000000a', false)$$,
  'last admin', 'the last admin cannot remove their own admin role');

select * from finish();
rollback;
