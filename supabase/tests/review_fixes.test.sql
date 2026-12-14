begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Admin only after the email is confirmed.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'adria.rebollo@gmail.com', '{"full_name":"Impostor"}');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'user', 'an unconfirmed signup with the admin email is not admin');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000a1';
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'admin', 'confirming the admin email grants admin');

-- Avatar: the owner can read their own object metadata (needed for upsert).
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'pic@test.cat', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'other@test.cat', now());
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '00000000-0000-0000-0000-0000000000c1/avatar.jpg', '00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1, 'a user can read their own avatar object');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'a user cannot list other users'' avatar objects');
-- Admins manage every member's photo (admin_member_edit), so they see them all.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1, 'an admin sees every avatar object');

-- Keepalive ping callable by anon.
reset role;
set local role anon;
select is(public.ping(), 1, 'anon can call ping() for the keepalive job');

select * from finish();
rollback;
