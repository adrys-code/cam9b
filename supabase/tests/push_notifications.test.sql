begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- Fixtures: admin, member A, member B.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000030', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000031', 'pa@test.cat', '{"full_name":"Anna"}', now()),
  ('00000000-0000-0000-0000-000000000032', 'pb@test.cat', '{"full_name":"Bernat"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000032');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000030';

select is((select push_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000031'), true,
  'push is on by default');

-- 1. anon: nothing.
set local role anon;
select throws_ok($$select * from public.push_tokens$$, '42501', null, 'anon cannot read push_tokens');
select throws_ok($$select public.register_push_token('tok-anon')$$, '42501', null, 'anon cannot register a token');

-- 2. Member A registers its device.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
select lives_ok($$select public.register_push_token('tok-a', 'android')$$, 'a member registers a token');
select lives_ok($$select public.register_push_token('tok-a', 'android')$$, 'registering again is idempotent');
select is((select count(*)::int from public.push_tokens), 1, 'A sees its one token');
select throws_ok(
  $$insert into public.push_tokens (user_id, token) values ('00000000-0000-0000-0000-000000000032', 'tok-forged')$$,
  '42501', null, 'A cannot insert a token for B');
select lives_ok($$update public.profiles set push_enabled = false where id = '00000000-0000-0000-0000-000000000031'$$,
  'a member can turn push off');
select is((select push_enabled from public.profiles where id = '00000000-0000-0000-0000-000000000031'), false,
  'the opt-out is saved');

-- 3. Member B: cannot see or delete A's token.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 0, 'B cannot see A''s token');
delete from public.push_tokens where token = 'tok-a';
select lives_ok($$select public.unregister_push_token('tok-a')$$, 'unregistering someone else''s token is a no-op');
select lives_ok($$select public.register_push_token('tok-b')$$, 'B registers its own device');

-- 4. Admin: no special access to tokens.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000030","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 0, 'an admin cannot read anyone''s tokens');

reset role;
select is((select user_id::text from public.push_tokens where token = 'tok-a'),
  '00000000-0000-0000-0000-000000000031', 'A''s token survived B''s delete attempts');

-- 5. The same device signs in as B: the token moves to B.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}';
select public.register_push_token('tok-a');
reset role;
select is((select user_id::text from public.push_tokens where token = 'tok-a'),
  '00000000-0000-0000-0000-000000000032', 're-registering a device moves its token to the new account');

-- 6. Logout removes the caller's token.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}';
select public.unregister_push_token('tok-b');
select is((select count(*)::int from public.push_tokens where token = 'tok-b'), 0, 'logout removes the token');

-- 7. The server (service role) reads every token.
-- The installed web app (iPhone, Mac) stores its browser subscription as a 'web' token.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}';
select lives_ok($$select public.register_push_token('{"endpoint":"https://web.push.apple.com/x","keys":{"p256dh":"p","auth":"a"}}', 'web')$$,
  'a browser subscription registers as a web token');
select is((select platform from public.push_tokens where token like '{"endpoint"%'), 'web', 'stored with platform web');
select throws_ok($$select public.register_push_token('tok-x', 'windows')$$, '23514', null, 'unknown platforms are rejected');
select public.unregister_push_token('{"endpoint":"https://web.push.apple.com/x","keys":{"p256dh":"p","auth":"a"}}');

set local role service_role;
select is((select count(*)::int from public.push_tokens), 1, 'service_role reads tokens');
select lives_ok($$delete from public.push_tokens where token = 'tok-a'$$, 'service_role deletes stale tokens');

select * from finish();
rollback;
