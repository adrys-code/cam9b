begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Owner decision: attendance is handled in WhatsApp. Nobody can sign up, answer, decide or leave
-- any more, so no attendance notice can be queued. The tables and their data stay.
select ok(not has_function_privilege('authenticated', 'public.join_outing(uuid)', 'execute'),
  'a signed-in user cannot sign up to an outing');
select ok(not has_function_privilege('authenticated', 'public.rsvp(uuid, boolean)', 'execute'),
  'a signed-in user cannot answer going / not going');
select ok(not has_function_privilege('authenticated', 'public.leave_event(uuid)', 'execute'),
  'a signed-in user cannot leave an event');
select ok(not has_function_privilege('authenticated', 'public.decide_participant(uuid, uuid, boolean)', 'execute'),
  'an organizer cannot accept or reject participants');
select ok(not has_function_privilege('anon', 'public.rsvp(uuid, boolean)', 'execute'),
  'anon cannot answer going / not going');
select ok(not has_function_privilege('anon', 'public.join_outing(uuid)', 'execute'),
  'anon cannot sign up to an outing');

-- Calling it as a member is refused before anything is written.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000091', 'ra-x@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000092', 'rb-x@test.cat', '{"full_name":"Bernat Soci"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000092');
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000d1', 'event', 'Sopar', now() + interval '3 days', false,
   '00000000-0000-0000-0000-000000000091');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092","role":"authenticated"}';
select throws_ok($$select public.rsvp('00000000-0000-0000-0000-0000000000d1', true)$$,
  '42501', null, 'a member answering "Hi aniré" is refused');
reset role;
select is((select count(*)::int from public.event_notices where event_id = '00000000-0000-0000-0000-0000000000d1'),
  0, 'no attendance notice is queued');

-- What is still read stays callable (the crònica editor, old counts).
select ok(has_function_privilege('authenticated', 'public.event_participant_list(uuid)', 'execute'),
  'event_participant_list is still callable');
select ok(has_function_privilege('anon', 'public.event_counts(uuid)', 'execute'),
  'event_counts is still callable');

select * from finish();
rollback;
