begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Owner decision: attendance is handled in WhatsApp. Its tables, data, functions and the places
-- limit are gone (20261231000006_remove_attendance.sql).
select hasnt_table('public', 'event_participants', 'event_participants is gone');
select hasnt_table('public', 'event_notices', 'event_notices is gone');
select hasnt_type('public', 'participant_status', 'participant_status is gone');
select hasnt_column('public', 'events', 'max_places', 'events.max_places is gone');
select hasnt_function('public', 'join_outing', 'join_outing is gone');
select hasnt_function('public', 'rsvp', 'rsvp is gone');
select hasnt_function('public', 'leave_event', 'leave_event is gone');
select hasnt_function('public', 'decide_participant', 'decide_participant is gone');
select hasnt_function('public', 'event_participant_list', 'event_participant_list is gone');
select hasnt_function('public', 'event_counts', 'event_counts is gone');
select hasnt_function('public', 'is_accepted_participant', 'is_accepted_participant is gone');

-- The WhatsApp link is read through one function (one line to change who may read it).
select has_function('public', 'can_read_event_link', array['uuid'], 'can_read_event_link exists');
select ok(not has_function_privilege('anon', 'public.can_read_event_link(uuid)', 'execute'),
  'anon cannot call can_read_event_link');
select policies_are('public', 'event_links',
  array['links: who may read', 'links: organizer insert', 'links: organizer update', 'links: organizer delete'],
  'event_links keeps its write policies and reads only through can_read_event_link');

-- The crònica's "Hi van anar" candidates: member_directory, members only.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000091', 'ra-x@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-000000000092', 'rb-x@test.cat', '{"full_name":"Bernat Usuari"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000091';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000091","role":"authenticated"}';
select ok(exists (select 1 from public.member_directory where id = '00000000-0000-0000-0000-000000000091'),
  'a member reads the members list');
select ok(not exists (select 1 from public.member_directory where id = '00000000-0000-0000-0000-000000000092'),
  'the members list holds members only');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092","role":"authenticated"}';
select is((select count(*)::int from public.member_directory), 0, 'a non-member reads no members');
reset role;

select * from finish();
rollback;
