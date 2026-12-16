begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Fixtures: organizer member A (with a photo), member B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000071', 'oa@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000072', 'ob@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000073', 'oc@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000072');
update public.profiles set avatar_path = 'a/anna.jpg' where id = '00000000-0000-0000-0000-000000000071';

insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000a1', 'private_outing', 'Canigó', now() + interval '7 days', false,
   '00000000-0000-0000-0000-000000000071'),
  ('00000000-0000-0000-0000-0000000000a2', 'event', 'Festa oberta', now() + interval '3 days', true,
   '00000000-0000-0000-0000-000000000071'),
  ('00000000-0000-0000-0000-0000000000a3', 'event', 'Sense autor', now() + interval '3 days', true, null);

set local role authenticated;

-- A member sees who organizes, with the photo.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000072","role":"authenticated"}';
select results_eq($$select full_name, avatar_path from public.event_organizer('00000000-0000-0000-0000-0000000000a1')$$,
  $$values ('Anna Organitzadora'::text, 'a/anna.jpg'::text)$$, 'a member sees the organizer of a private outing');
select results_eq($$select full_name from public.event_organizer('00000000-0000-0000-0000-0000000000a2')$$,
  $$values ('Anna Organitzadora'::text)$$, 'a member sees the organizer of a public event');
select is_empty($$select * from public.event_organizer('00000000-0000-0000-0000-0000000000a3')$$,
  'an event with no author has no organizer');

-- Someone signed in who is not a member sees nobody, even on a public event.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000073","role":"authenticated"}';
select is_empty($$select * from public.event_organizer('00000000-0000-0000-0000-0000000000a2')$$,
  'a non-member does not see the organizer');
select is_empty($$select * from public.event_organizer('00000000-0000-0000-0000-0000000000a1')$$,
  'a non-member does not see the organizer of a private outing');
reset role;

set local role anon;
select throws_ok($$select * from public.event_organizer('00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'anon cannot call event_organizer');
reset role;

select * from finish();
rollback;
