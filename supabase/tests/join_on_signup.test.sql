begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- One-step join: the sign-up metadata carries the request, created when the email is confirmed.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000e0001', 'joiner@test.cat',
   '{"full_name":"Jana Joiner","join":{"phone":" 600 111 222 ","is_federated":true,"motivation":"  Muntanya  "}}');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000e0001'), 1,
  'the profile is created at sign-up as usual');
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0001'), 0,
  'no request before the email is confirmed (typos and spam never reach the admins)');

update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000e0001';
select results_eq(
  $$select full_name, phone, is_federated, motivation, status::text, notified_at is null
      from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0001'$$,
  $$values ('Jana Joiner', '600 111 222', true, 'Muntanya', 'pending', true)$$,
  'confirming creates one pending, not yet announced request with trimmed fields');

update auth.users set email_confirmed_at = null where id = '00000000-0000-0000-0000-0000000e0001';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000e0001';
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0001'), 1,
  'confirming again does not create a second request');

-- Confirmations off: the user arrives already confirmed.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000e0002', 'quick@test.cat',
   '{"full_name":"Quim","join":{"phone":"+34600111333","is_federated":false,"motivation":""}}', now());
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0002' and status = 'pending'), 1,
  'a sign-up that is already confirmed gets its request straight away');

-- Malformed metadata never blocks the sign-up and never creates a request.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000e0003', 'badphone@test.cat', '{"full_name":"Bad Phone","join":{"phone":"12"}}', now()),
  ('00000000-0000-0000-0000-0000000e0004', 'string@test.cat', '{"full_name":"Str","join":"yes please"}', now()),
  ('00000000-0000-0000-0000-0000000e0005', 'noname@test.cat', '{"join":{"phone":"600111444"}}', now()),
  ('00000000-0000-0000-0000-0000000e0006', 'plain@test.cat', '{"full_name":"Plain"}', now()),
  ('00000000-0000-0000-0000-0000000e0007', 'weird@test.cat',
   '{"full_name":"Weird","join":{"phone":600111555,"is_federated":"yes","motivation":{"x":1}}}', now());
select is((select count(*)::int from public.profiles where id::text like '00000000-0000-0000-0000-0000000e000%'), 7,
  'every sign-up still gets its profile');
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0003'), 0, 'an invalid phone creates no request');
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0004'), 0, 'a non-object join creates no request');
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0005'), 0, 'no name, no request');
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0006'), 0, 'a plain sign-up creates no request');
select is((select count(*)::int from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0007'), 0, 'a non-text phone creates no request');

-- Long motivations are cut, not rejected.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000e0008', 'long@test.cat',
   jsonb_build_object('full_name', 'Llarg', 'join', jsonb_build_object('phone', '600111666', 'is_federated', 'true', 'motivation', repeat('a', 1500))), now());
select results_eq(
  $$select length(motivation), is_federated from public.membership_requests where user_id = '00000000-0000-0000-0000-0000000e0008'$$,
  $$values (1000, false)$$,
  'motivation is cut to 1000 characters; is_federated must be a real boolean');

-- Clients can still create their own request, but cannot pre-mark it as announced.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000e0006","role":"authenticated"}';
select lives_ok(
  $$insert into public.membership_requests (user_id, full_name, phone, is_federated, motivation)
    values ('00000000-0000-0000-0000-0000000e0006', 'Plain', '600111777', false, '')$$,
  'a signed-in user can still send a request from /membership');
select throws_ok(
  $$insert into public.membership_requests (user_id, full_name, phone, notified_at)
    values ('00000000-0000-0000-0000-0000000e0003', 'Bad Phone', '600111888', now())$$,
  '42501', null, 'clients cannot set notified_at (it would silence the admin email)');

select * from finish();
rollback;
