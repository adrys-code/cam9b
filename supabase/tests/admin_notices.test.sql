begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000040', 'admin-n@test.cat', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000041', 'other-n@test.cat', '{"full_name":"Altre"}', now());
update public.profiles set role = 'admin'
  where id in ('00000000-0000-0000-0000-000000000040', '00000000-0000-0000-0000-000000000041');

select is((select admin_push_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000040'), true,
  'admin notices by push are on by default');
select is((select admin_email_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000040'), true,
  'admin notices by email are on by default');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000040","role":"authenticated"}';
select lives_ok(
  $$update public.profiles set admin_push_enabled = false, admin_email_enabled = false
    where id = '00000000-0000-0000-0000-000000000040'$$,
  'an admin turns their admin notices off');
select is((select admin_push_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000040'), false,
  'push off is saved');
select is((select admin_email_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000040'), false,
  'email off is saved');
update public.profiles set admin_email_enabled = false where id = '00000000-0000-0000-0000-000000000041';
reset role;
select is((select admin_email_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000041'), true,
  'nobody changes another admin''s setting');

set local role service_role;
select is((select count(*)::int from public.profiles
  where role = 'admin' and admin_email_enabled and id in ('00000000-0000-0000-0000-000000000040', '00000000-0000-0000-0000-000000000041')), 1,
  'the functions see who still wants the emails');

select * from finish();
rollback;
