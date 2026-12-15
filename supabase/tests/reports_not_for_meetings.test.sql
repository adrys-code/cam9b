begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- Crònicas are for outings and club events; meetings are internal and have minutes instead.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000031', 'rn@test.cat', '{"full_name":"Rita Organitzadora"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000031';
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'event', 'Festa', now() - interval '1 day', true,
   '00000000-0000-0000-0000-000000000031'),
  ('00000000-0000-0000-0000-0000000000f2', 'meeting', 'Junta', now() - interval '1 day', true,
   '00000000-0000-0000-0000-000000000031');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
select lives_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000f1', 'Quina festa', null, null, '{}', '{}', '')$$,
  'the organizer can write the crònica of a club event');
select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000f2', 'Acta?', null, null, '{}', '{}', '')$$,
  '42501', null, 'a meeting never gets a crònica, not even from its organizer');

reset role;
select is((select count(*)::int from public.outing_reports where event_id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'no crònica was saved for the meeting');

set local role anon;
select is((select body from public.outing_reports where event_id = '00000000-0000-0000-0000-0000000000f1'),
  'Quina festa', 'anon reads the crònica of a public club event');

-- The seeded crònicas of the club events (nobody wrote them) are gone; the events stay.
reset role;
select is((select count(*)::int from public.events
            where id in ('00000000-0000-4000-8000-000000002026', '00000000-0000-4000-8000-000000002025',
                         '00000000-0000-4000-8000-000000001214')),
  3, 'the seeded club events themselves are kept');

select * from finish();
rollback;
