begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Owner decision: every new event starts private; an official outing is only public when its
-- creator turns the toggle on. A private outing is always members-only.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000051', 'pd-a@test.cat', '{"full_name":"Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000052', 'pd-b@test.cat', '{"full_name":"Soci"}', now()),
  ('00000000-0000-0000-0000-000000000053', 'pd-c@test.cat', '{"full_name":"Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000052');

insert into public.events (id, type, title, starts_at, created_by) values
  ('00000000-0000-0000-0000-0000000000b1', 'official_outing', 'Oficial per defecte', now() + interval '7 days',
   '00000000-0000-0000-0000-000000000051'),
  ('00000000-0000-0000-0000-0000000000b4', 'meeting', 'Reunió per defecte', now() + interval '7 days',
   '00000000-0000-0000-0000-000000000051'),
  ('00000000-0000-0000-0000-0000000000b5', 'event', 'Festa per defecte', now() + interval '7 days',
   '00000000-0000-0000-0000-000000000051');
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000b2', 'official_outing', 'Oficial pública', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000051'),
  ('00000000-0000-0000-0000-0000000000b3', 'private_outing', 'Privada', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000051');
insert into public.outing_reports (event_id, body) values
  ('00000000-0000-0000-0000-0000000000b1', 'Crònica de socis');

-- 1. Defaults and the trigger.
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  false, 'a new official outing starts private');
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b4'),
  false, 'a new meeting starts private');
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b5'),
  false, 'a new event starts private');
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b2'),
  true, 'an official outing created public is public');
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b3'),
  false, 'a private outing is always private');
update public.events set is_public = false where id = '00000000-0000-0000-0000-0000000000b2';
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b2'),
  false, 'an official outing can be made private');
update public.events set is_public = true where id = '00000000-0000-0000-0000-0000000000b2';
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000b2'),
  true, 'and public again');

-- 2. Anon: a private official outing and its report stay hidden.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  0, 'anon does not see a private official outing');
select is((select count(*)::int from public.outing_reports where event_id = '00000000-0000-0000-0000-0000000000b1'),
  0, 'anon does not see the report of a private official outing');
reset role;

-- 3. A plain user can neither see nor join it; a member can.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000053","role":"authenticated"}';
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  0, 'a non-member does not see a private official outing');
select throws_ok($$select public.join_outing('00000000-0000-0000-0000-0000000000b1')$$,
  'not allowed', 'a non-member cannot join a private official outing');
select is(public.join_outing('00000000-0000-0000-0000-0000000000b2')::text, 'pending',
  'a non-member can still join a public official outing');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000052","role":"authenticated"}';
select is(public.join_outing('00000000-0000-0000-0000-0000000000b1')::text, 'pending',
  'a member can join a private official outing');
reset role;

select * from finish();
rollback;
