begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

-- Fixtures: admin, member A (organizer), member B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000010', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000011', 'a@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000012', 'b@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000013', 'c@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012');

-- Events created by A (as the test superuser; RLS is exercised below).
insert into public.events (id, type, title, starts_at, max_places, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000e1', 'official_outing', 'Oficial', now() + interval '7 days', 1, true,
   '00000000-0000-0000-0000-000000000011'),
  ('00000000-0000-0000-0000-0000000000e2', 'private_outing', 'Privada', now() + interval '7 days', null, true,
   '00000000-0000-0000-0000-000000000011'),
  ('00000000-0000-0000-0000-0000000000e3', 'meeting', 'Reunió', now() + interval '3 days', null, false,
   '00000000-0000-0000-0000-000000000011'),
  ('00000000-0000-0000-0000-0000000000e4', 'official_outing', 'Passada', now() - interval '1 day', null, true,
   '00000000-0000-0000-0000-000000000011');
-- A public meeting whose minutes are still members-only.
insert into public.events (id, type, title, starts_at, is_public, minutes_text, created_by) values
  ('00000000-0000-0000-0000-0000000000e6', 'meeting', 'Assemblea oberta', now() - interval '2 days', true,
   'Acta secreta', '00000000-0000-0000-0000-000000000011');
insert into public.event_links (event_id, whatsapp_url) values
  ('00000000-0000-0000-0000-0000000000e1', 'https://chat.whatsapp.com/AbC');

-- 1. Visibility: an official outing keeps what it was created with; a private outing is forced private.
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000e1'),
  true, 'an official outing created public stays public');
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000e2'),
  false, 'a private outing is always private');

-- 2. Anon.
set local role anon;
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000e1'),
  1, 'anon sees the public outing');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000e2'),
  0, 'anon does not see the private outing');

-- 3/4. Plain user C.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000e2'),
  0, 'a non-member cannot see the private outing');
select throws_ok(
  $$insert into public.events (type, title, starts_at, created_by)
    values ('official_outing', 'Meva', now() + interval '1 day', '00000000-0000-0000-0000-000000000013')$$,
  '42501', null, 'a non-member cannot create events');

-- 3. Member B sees the private outing.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000e2'),
  1, 'a member sees the private outing');

-- 5. Member A creates an outing; the trigger also applies on update.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select lives_ok(
  $$insert into public.events (id, type, title, starts_at, created_by)
    values ('00000000-0000-0000-0000-0000000000e5', 'private_outing', 'Nova', now() + interval '10 days',
            '00000000-0000-0000-0000-000000000011')$$,
  'a member can create an outing as themselves');
select is((select created_by from public.events where id = '00000000-0000-0000-0000-0000000000e5'),
  '00000000-0000-0000-0000-000000000011'::uuid, 'the new outing belongs to its creator');
update public.events set title = 'Oficial editada' where id = '00000000-0000-0000-0000-0000000000e1';
select is((select is_public from public.events where id = '00000000-0000-0000-0000-0000000000e1'),
  true, 'editing an official outing keeps its stored visibility');
select throws_ok(
  $$update public.events set created_by = '00000000-0000-0000-0000-000000000012' where id = '00000000-0000-0000-0000-0000000000e1'$$,
  '42501', null, 'created_by cannot be changed');

-- 6/7. C signs up.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is(public.join_outing('00000000-0000-0000-0000-0000000000e1')::text, 'pending',
  'a registered user can join an official outing as pending');
select throws_ok($$select public.join_outing('00000000-0000-0000-0000-0000000000e2')$$,
  'not allowed', 'a non-member cannot join a private outing');
select is(public.join_outing('00000000-0000-0000-0000-0000000000e1')::text, 'pending',
  'joining twice returns the same status');
select is((select count(*)::int from public.event_participants where event_id = '00000000-0000-0000-0000-0000000000e1'),
  1, 'joining twice keeps a single row');
update public.events set title = 'Hack' where id = '00000000-0000-0000-0000-0000000000e1';
reset role;
select is((select title from public.events where id = '00000000-0000-0000-0000-0000000000e1'),
  'Oficial editada', 'a non-organizer cannot edit the event');
set local role authenticated;

-- 9. Decisions.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select throws_ok(
  $$select public.decide_participant('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000013', true)$$,
  'not allowed', 'a member who is not the organizer cannot decide');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select public.decide_participant('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000013', true);
select is((select status::text from public.event_participants
            where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-000000000013'),
  'accepted', 'the organizer accepts a participant');

-- 8. Full outing (max_places = 1, one accepted): B can still join.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is(public.join_outing('00000000-0000-0000-0000-0000000000e1')::text, 'pending',
  'joining a full outing still works (waiting list)');

-- 10. WhatsApp link.
select is((select count(*)::int from public.event_links where event_id = '00000000-0000-0000-0000-0000000000e1'),
  0, 'a pending participant does not see the WhatsApp link');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is((select whatsapp_url from public.event_links where event_id = '00000000-0000-0000-0000-0000000000e1'),
  'https://chat.whatsapp.com/AbC', 'an accepted participant sees the WhatsApp link');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.event_links), 0, 'anon does not see WhatsApp links');

-- 11. Participant list.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select is((select count(*)::int from public.event_participant_list('00000000-0000-0000-0000-0000000000e1')),
  2, 'the organizer sees every participant');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is((select array_agg(status::text) from public.event_participant_list('00000000-0000-0000-0000-0000000000e1')),
  array['accepted'], 'a member only sees accepted participants');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is((select count(*)::int from public.event_participant_list('00000000-0000-0000-0000-0000000000e1')),
  0, 'a non-member sees no participants');

-- 12. RSVP on a private meeting.
select throws_ok($$select public.rsvp('00000000-0000-0000-0000-0000000000e3', true)$$,
  'not allowed', 'a non-member cannot RSVP to a private meeting');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is(public.rsvp('00000000-0000-0000-0000-0000000000e3', true)::text, 'going', 'a member RSVPs going');

-- 13. Leave.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is(public.leave_event('00000000-0000-0000-0000-0000000000e1')::text, 'accepted',
  'leaving returns the previous status');
select is((select count(*)::int from public.event_participants
            where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-000000000013'),
  0, 'leaving removes the row');
select is(public.leave_event('00000000-0000-0000-0000-0000000000e2'), null,
  'leaving an event you never joined returns null');
select throws_ok($$select * from public.event_notices$$, '42501', null, 'users cannot read the notice log');
reset role;
select is((select count(*)::int from public.event_notices
            where event_id = '00000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-000000000013'
              and kind = 'left' and sent_at is null),
  1, 'a real leave records a pending "left" notice');
select is((select count(*)::int from public.event_notices
            where event_id = '00000000-0000-0000-0000-0000000000e2' and user_id = '00000000-0000-0000-0000-000000000013'),
  0, 'leaving an event you never joined records no notice');
set local role authenticated;

-- 14. Started event.
select throws_ok($$select public.join_outing('00000000-0000-0000-0000-0000000000e4')$$,
  'event closed', 'cannot join an outing that already started');

-- 15. Outing reports.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select lives_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000e4', 'Gran dia', ' ', null, '{}',
            array['00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000013']::uuid[], '')$$,
  'the organizer can save the report');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000e4', 'Meu', null, null, '{}', '{}', '')$$,
  '42501', null, 'a member who is not the organizer cannot write the report');
select throws_ok(
  $$insert into public.outing_reports (event_id, body) values ('00000000-0000-0000-0000-0000000000e5', 'x')$$,
  '42501', null, 'reports cannot be written directly');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000e4', 'x', 'javascript:alert(1)', null, '{}', '{}', '')$$,
  '23514', null, 'report links must be http(s)');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';

-- 16. Attendees: members only.
select is((select count(*)::int from public.report_attendees('00000000-0000-0000-0000-0000000000e4')),
  2, 'a member sees who attended');
select is((select cardinality(attendee_ids) from public.report_private('00000000-0000-0000-0000-0000000000e4')),
  2, 'a member gets the attendee ids and guests of a report');
select is((select minutes_text from public.event_minutes('00000000-0000-0000-0000-0000000000e6')),
  'Acta secreta', 'a member reads the minutes of a public meeting');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is((select count(*)::int from public.report_private('00000000-0000-0000-0000-0000000000e4')),
  0, 'a signed-in non-member gets no attendee ids or guests');
select is((select count(*)::int from public.event_minutes('00000000-0000-0000-0000-0000000000e6')),
  0, 'a signed-in non-member gets no minutes, even of a public meeting');
select throws_ok($$select guests from public.outing_reports$$,
  '42501', null, 'a signed-in non-member cannot read the guests column directly');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select attendee_ids from public.outing_reports$$,
  '42501', null, 'anon cannot read the attendee ids directly');
select is((select count(*)::int from public.report_private('00000000-0000-0000-0000-0000000000e4')),
  0, 'anon gets no attendee ids or guests');
select throws_ok($$select minutes_text from public.events$$,
  '42501', null, 'anon cannot read minutes directly');
select is((select count(*)::int from public.event_minutes('00000000-0000-0000-0000-0000000000e6')),
  0, 'anon gets no minutes');
select is((select title from public.events where id = '00000000-0000-0000-0000-0000000000e6'),
  'Assemblea oberta', 'anon still sees the public meeting itself');
select is((select body from public.outing_reports where event_id = '00000000-0000-0000-0000-0000000000e4'),
  'Gran dia', 'anon can read the report of a public outing');
select is((select count(*)::int from public.report_attendees('00000000-0000-0000-0000-0000000000e4')),
  0, 'anon does not see who attended');

-- 17. Counts.
select is((select pending from public.event_counts('00000000-0000-0000-0000-0000000000e1')),
  1, 'anon can read the counts of a public outing');
select is((select count(*)::int from public.event_counts('00000000-0000-0000-0000-0000000000e2')),
  0, 'anon gets no counts for a private outing');

-- Seeded past outings (Task 2): public, each with a report.
select is((select count(*)::int from public.outing_reports r join public.events e on e.id = r.event_id
            where e.id in ('00000000-0000-4000-8000-000000001212', '00000000-0000-4000-8000-000000001107')),
  2, 'anon sees the two seeded outings with their report');

-- Seeded club events (Task 11): Rocobloc 2025/2026 and the open day, all public to anon.
select is((select count(*)::int from public.events
            where type = 'event' and is_public
              and id in ('00000000-0000-4000-8000-000000002026', '00000000-0000-4000-8000-000000002025',
                         '00000000-0000-4000-8000-000000000909')),
  3, 'anon sees the three seeded club events');
-- Their seeded crònicas (nobody wrote them) were deleted; Roca'n'Beer's too.
select is((select count(*)::int from public.outing_reports
            where event_id in ('00000000-0000-4000-8000-000000002026', '00000000-0000-4000-8000-000000002025',
                               '00000000-0000-4000-8000-000000001214')),
  0, 'the seeded club events have no crònica');
select is((select starts_at from public.events where id = '00000000-0000-4000-8000-000000002026'),
  '2026-06-13 16:00:00+02'::timestamptz, 'Rocobloc 2026 starts at 16:00 Madrid time');

-- Storage buckets.
reset role;
select is((select count(*)::int from storage.buckets where id in ('event-covers', 'report-photos', 'minutes')),
  3, 'the event storage buckets exist');

select * from finish();
rollback;
