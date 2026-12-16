begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000071', 'admin-u@test.cat', '{"full_name":"Anna Admin"}', now()),
  ('00000000-0000-0000-0000-000000000072', 'user-u@test.cat', '{"full_name":"Uri Usuari"}', now()),
  ('00000000-0000-0000-0000-000000000073', 'soci-u@test.cat', '{"full_name":"Sara Sòcia"}', now());
-- The only admins of this test: everyone else becomes a plain user for the "last admin" checks.
update public.profiles set role = 'user' where role = 'admin';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000071';
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000073';
insert into public.membership_requests (user_id, full_name, phone) values
  ('00000000-0000-0000-0000-000000000072', 'Uri Usuari', '600000000');
insert into public.membership_fees (user_id, year, paid_on) values
  ('00000000-0000-0000-0000-000000000072', 2026, '2026-01-10');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000071","role":"authenticated"}';

select is((select role::text from public.admin_member_list(2026) where id = '00000000-0000-0000-0000-000000000072'),
  'user', 'the list has plain users too');
select is((select fee_paid_on from public.admin_member_list(2026) where id = '00000000-0000-0000-0000-000000000072'),
  null, 'a plain user shows no fee');
select is((select count(*)::int from public.admin_member_list(2026) where id in (
  '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000073')), 2, 'and members and admins');

select lives_ok($$select public.admin_set_role('00000000-0000-0000-0000-000000000072', 'member')$$, 'Fes soci');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-000000000072'), 'member', 'the user is a member');
select is((select status::text from public.membership_requests where user_id = '00000000-0000-0000-0000-000000000072'),
  'approved', 'their pending request is settled as approved');

select lives_ok($$select public.admin_set_role('00000000-0000-0000-0000-000000000073', 'admin')$$, 'Fes admin');
select lives_ok($$select public.admin_set_role('00000000-0000-0000-0000-000000000073', 'user')$$, 'Treu de soci an admin while another admin remains');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-000000000073'), 'user', 'back to a plain user');

select throws_ok($$select public.admin_set_role('00000000-0000-0000-0000-000000000071', 'member')$$,
  'P0001', 'last admin', 'never leaves the club without an admin');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000072","role":"authenticated"}';
select throws_ok($$select public.admin_set_role('00000000-0000-0000-0000-000000000072', 'admin')$$,
  '42501', null, 'a member cannot change roles');
select throws_ok($$select * from public.admin_member_list(2026)$$, '42501', null, 'nor list the accounts');

select * from finish();
rollback;
