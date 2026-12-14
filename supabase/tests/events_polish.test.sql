begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures: organizer member A, member B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000021', 'pa@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000022', 'pb@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000023', 'pc@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000022');

insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'meeting', 'Assemblea oberta', now() + interval '3 days', true,
   '00000000-0000-0000-0000-000000000021'),
  ('00000000-0000-0000-0000-0000000000f2', 'event', 'Festa oberta', now() + interval '3 days', true,
   '00000000-0000-0000-0000-000000000021'),
  ('00000000-0000-0000-0000-0000000000f3', 'event', 'Sopar de socis', now() + interval '3 days', false,
   '00000000-0000-0000-0000-000000000021'),
  ('00000000-0000-0000-0000-0000000000f4', 'official_outing', 'Oficial', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000021');

set local role authenticated;

-- 1. RSVP: only members attend meetings, even public ones; a public event is open to anyone signed in.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}';
select throws_ok($$select public.rsvp('00000000-0000-0000-0000-0000000000f1', true)$$,
  'not allowed', 'a non-member cannot RSVP to a public meeting');
select is(public.rsvp('00000000-0000-0000-0000-0000000000f2', true)::text, 'going',
  'a non-member can RSVP to a public event');
select throws_ok($$select public.rsvp('00000000-0000-0000-0000-0000000000f3', true)$$,
  'not allowed', 'a non-member cannot RSVP to a private event');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000022","role":"authenticated"}';
select is(public.rsvp('00000000-0000-0000-0000-0000000000f1', false)::text, 'not_going',
  'a member can RSVP to a public meeting');
select is(public.rsvp('00000000-0000-0000-0000-0000000000f3', true)::text, 'going',
  'a member can RSVP to a private event');
reset role;
set local role anon;
select throws_ok($$select public.rsvp('00000000-0000-0000-0000-0000000000f2', true)$$,
  '42501', null, 'anon cannot call rsvp');
reset role;
set local role authenticated;

-- 2. A rejected participant cannot leave and join again to escape the rejection.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}';
select is(public.join_outing('00000000-0000-0000-0000-0000000000f4')::text, 'pending', 'C joins as pending');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000021","role":"authenticated"}';
select lives_ok($$select public.decide_participant('00000000-0000-0000-0000-0000000000f4',
  '00000000-0000-0000-0000-000000000023', false)$$, 'the organizer rejects C');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}';
select is(public.leave_event('00000000-0000-0000-0000-0000000000f4')::text, 'rejected',
  'leaving as rejected returns rejected');
select is(public.join_outing('00000000-0000-0000-0000-0000000000f4')::text, 'rejected',
  'joining again after leaving stays rejected');
reset role;
select is((select status::text from public.event_participants
            where event_id = '00000000-0000-0000-0000-0000000000f4' and user_id = '00000000-0000-0000-0000-000000000023'),
  'rejected', 'the rejected row is kept');
select is((select count(*)::int from public.event_notices
            where event_id = '00000000-0000-0000-0000-0000000000f4' and user_id = '00000000-0000-0000-0000-000000000023'
              and kind = 'left'),
  0, 'a rejected "leave" records no "left" notice');

select * from finish();
rollback;
