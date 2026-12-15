begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Fixtures: admin, members A and B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c0', 'cal-admin@test.cat', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'cal-a@test.cat', '{"full_name":"Anna"}', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'cal-b@test.cat', '{"full_name":"Bernat"}', now()),
  ('00000000-0000-0000-0000-0000000000c3', 'cal-c@test.cat', '{"full_name":"Clara"}', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c0';
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
update public.profiles set role = 'user' where id = '00000000-0000-0000-0000-0000000000c3';

-- Events: one of each visibility, plus one before the feed window.
insert into public.events (id, type, title, description, starts_at, is_public, minutes_text, created_by) values
  ('00000000-0000-0000-0000-00000000ce01', 'official_outing', 'CAL public outing', 'd', now() + interval '3 days', true, null,
    '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-00000000ce02', 'private_outing', 'CAL private outing', 'd', now() + interval '4 days', false, null,
    '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-00000000ce03', 'event', 'CAL members event', 'd', now() + interval '5 days', false, null,
    '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-00000000ce04', 'meeting', 'CAL meeting', 'd', now() + interval '6 days', false, 'SECRET MINUTES',
    '00000000-0000-0000-0000-0000000000c0'),
  ('00000000-0000-0000-0000-00000000ce05', 'official_outing', 'CAL old outing', 'd', now() - interval '400 days', true, null,
    '00000000-0000-0000-0000-0000000000c1');

-- 0. Structure and grants.
select has_table('public', 'calendar_tokens', 'calendar_tokens exists');
select is((select relrowsecurity from pg_class where oid = 'public.calendar_tokens'::regclass), true, 'calendar_tokens has RLS on');
select is(has_table_privilege('anon', 'public.calendar_tokens', 'select'), false, 'anon has no select on calendar_tokens');
select is(has_table_privilege('authenticated', 'public.calendar_tokens', 'select'), false,
  'authenticated has no select on calendar_tokens');
select is(has_function_privilege('anon', 'public.my_calendar_token()', 'execute'), false, 'anon cannot execute my_calendar_token');
select is(has_function_privilege('authenticated', 'public.calendar_feed(text, timestamptz, integer)', 'execute'), false,
  'authenticated cannot execute calendar_feed');
select is(has_function_privilege('anon', 'public.calendar_feed(text, timestamptz, integer)', 'execute'), false,
  'anon cannot execute calendar_feed');

-- 1. anon: nothing.
set local role anon;
select throws_ok($$select * from public.calendar_tokens$$, '42501', null, 'anon cannot read calendar_tokens');
select throws_ok($$select public.my_calendar_token()$$, '42501', null, 'anon cannot call my_calendar_token');
select throws_ok($$select public.calendar_feed('x', now(), 10)$$, '42501', null, 'anon cannot call calendar_feed');

-- 2. Plain user C: no token.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';
select is(public.my_calendar_token(), null, 'a non-member gets no token');

-- 3. Member A: a stable, long, URL-safe token.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
create temp table tok (who text primary key, token text);
grant all on tok to authenticated, service_role;
insert into tok select 'a', public.my_calendar_token();
select matches((select token from tok where who = 'a'), '^[0-9a-f]{64}$', 'a member gets a 256-bit hex token');
select is(public.my_calendar_token(), (select token from tok where who = 'a'), 'the token is stable across calls');
select throws_ok($$select * from public.calendar_tokens$$, '42501', null, 'a member cannot read calendar_tokens directly');
select throws_ok($$select public.calendar_feed('x', now(), 10)$$, '42501', null, 'a member cannot call calendar_feed');

-- 4. Member B: its own, different token; cannot see A's.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
insert into tok select 'b', public.my_calendar_token();
select isnt((select token from tok where who = 'b'), (select token from tok where who = 'a'), 'each member has their own token');
select throws_ok(
  $$update public.calendar_tokens set token = 'x' where profile_id = '00000000-0000-0000-0000-0000000000c1'$$,
  '42501', null, 'B cannot overwrite A''s token');

-- 5. Admin: gets a token too.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c0","role":"authenticated"}';
select matches(public.my_calendar_token(), '^[0-9a-f]{64}$', 'an admin gets a token');

reset role;
select is((select count(*)::int from public.calendar_tokens where profile_id = '00000000-0000-0000-0000-0000000000c3'), 0,
  'no token row was created for the non-member');

-- 6. The feed (service_role, as the Edge Function calls it).
set local role service_role;
create temp table feed (label text primary key, body jsonb);
grant all on feed to service_role;
insert into feed select 'a', public.calendar_feed((select token from tok where who = 'a'), now() - interval '365 days', 500);
insert into feed select 'garbage', public.calendar_feed('nope', now() - interval '365 days', 500);
insert into feed select 'null', public.calendar_feed(null, now() - interval '365 days', 500);

select is((select (body ->> 'members')::boolean from feed where label = 'a'), true, 'a member''s token gives the members feed');
select set_eq(
  $$select e ->> 'title' from feed, jsonb_array_elements(body -> 'events') e where label = 'a' and e ->> 'title' like 'CAL %'$$,
  array['CAL public outing', 'CAL private outing', 'CAL members event', 'CAL meeting'],
  'members see public, private outings, members-only events and meetings in the window');
select is(
  (select count(*)::int from feed, jsonb_array_elements(body -> 'events') e
    where label = 'a' and not (e ?& array['id', 'title', 'description', 'starts_at', 'ends_at', 'location', 'destination', 'meeting_point', 'updated_at'])),
  0, 'every event has the calendar columns');
select is(
  (select count(*)::int from feed, jsonb_array_elements(body -> 'events') e, jsonb_object_keys(e) k
    where label = 'a' and k not in ('id', 'title', 'description', 'starts_at', 'ends_at', 'location', 'destination', 'meeting_point', 'updated_at')),
  0, 'and no other column (no minutes, organizer, participants or links)');
select is((select position('SECRET MINUTES' in body::text) from feed where label = 'a'), 0, 'minutes never reach the feed');

select is((select (body ->> 'members')::boolean from feed where label = 'garbage'), false, 'an unknown token gives the public feed');
select set_eq(
  $$select e ->> 'title' from feed, jsonb_array_elements(body -> 'events') e where label = 'garbage' and e ->> 'title' like 'CAL %'$$,
  array['CAL public outing'], 'an unknown token sees only public events');
select is((select (body ->> 'members')::boolean from feed where label = 'null'), false, 'no token gives the public feed');
select is(
  (select count(*)::int from feed, jsonb_array_elements(body -> 'events') e where e ->> 'is_public' is not null or e ? 'type'),
  0, 'is_public and type are not exposed either');

-- 7. A demoted member: public only.
reset role;
update public.profiles set role = 'user' where id = '00000000-0000-0000-0000-0000000000c1';
set local role service_role;
insert into feed select 'demoted', public.calendar_feed((select token from tok where who = 'a'), now() - interval '365 days', 500);
select is((select (body ->> 'members')::boolean from feed where label = 'demoted'), false, 'a former member gets the public feed');
select set_eq(
  $$select e ->> 'title' from feed, jsonb_array_elements(body -> 'events') e where label = 'demoted' and e ->> 'title' like 'CAL %'$$,
  array['CAL public outing'], 'a former member sees only public events');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is(public.my_calendar_token(), null, 'a former member is not given their token any more');

-- 8. A deleted profile: the token goes with it.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000c2';
select is((select count(*)::int from public.calendar_tokens where token = (select token from tok where who = 'b')), 0,
  'deleting the profile deletes its token');
set local role service_role;
insert into feed select 'gone', public.calendar_feed((select token from tok where who = 'b'), now() - interval '365 days', 500);
select is((select (body ->> 'members')::boolean from feed where label = 'gone'), false, 'a deleted member''s token gives the public feed');

-- 9. The limit applies.
insert into feed select 'limit', public.calendar_feed(null, now() - interval '365 days', 1);
select cmp_ok((select jsonb_array_length(body -> 'events') from feed where label = 'limit'), '<=', 1, 'p_limit caps the events');

select * from finish();
rollback;
