begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures: admin, member A (organizer), member B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000020', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000021', 'ma@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000022', 'mb@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000023', 'mc@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000022');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000020';

insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000e1', 'meeting', 'Assemblea 2025', '2025-03-01 18:00+00', true,
   '00000000-0000-0000-0000-000000000021'),
  ('00000000-0000-0000-0000-0000000000e2', 'meeting', 'Junta 2026', '2026-06-01 18:00+00', false,
   '00000000-0000-0000-0000-000000000021'),
  ('00000000-0000-0000-0000-0000000000e3', 'official_outing', 'Sortida', '2026-06-02 07:00+00', true,
   '00000000-0000-0000-0000-000000000021');

select is((select minutes_updated_at from public.events where id = '00000000-0000-0000-0000-0000000000e1'), null,
  'a meeting without minutes has no minutes timestamp');

-- 1. The trigger: set when the text or the file changes, untouched otherwise.
update public.events set minutes_text = 'Acords' where id = '00000000-0000-0000-0000-0000000000e1';
select isnt((select minutes_updated_at from public.events where id = '00000000-0000-0000-0000-0000000000e1'), null,
  'writing the minutes text sets minutes_updated_at');

-- Use a fixed old value to see what changes it.
alter table public.events disable trigger events_minutes_updated_at;
update public.events set minutes_updated_at = '2020-01-01' where id = '00000000-0000-0000-0000-0000000000e1';
alter table public.events enable trigger events_minutes_updated_at;

update public.events set title = 'Assemblea 2025' where id = '00000000-0000-0000-0000-0000000000e1';
select is((select minutes_updated_at from public.events where id = '00000000-0000-0000-0000-0000000000e1'), '2020-01-01'::timestamptz,
  'editing other columns leaves minutes_updated_at alone');

update public.events set minutes_updated_at = now() where id = '00000000-0000-0000-0000-0000000000e1';
select is((select minutes_updated_at from public.events where id = '00000000-0000-0000-0000-0000000000e1'), '2020-01-01'::timestamptz,
  'minutes_updated_at cannot be written directly (kept by the trigger)');

update public.events set minutes_path = '00000000-0000-0000-0000-0000000000e1/acta.pdf' where id = '00000000-0000-0000-0000-0000000000e1';
select ok((select minutes_updated_at from public.events where id = '00000000-0000-0000-0000-0000000000e1') > '2020-01-01'::timestamptz,
  'changing the minutes file sets minutes_updated_at');

-- 2. Column grants: nobody reads or writes the column directly.
set local role anon;
select throws_ok($$select minutes_updated_at from public.events$$, '42501', null,
  'anon cannot read minutes_updated_at');
select is((select count(*)::int from public.event_minutes('00000000-0000-0000-0000-0000000000e1')), 0,
  'anon gets no minutes row (members only, as before)');
select throws_ok($$select * from public.admin_meetings()$$, '42501', null, 'anon cannot call admin_meetings()');

set local role authenticated;
-- Member B.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000022","role":"authenticated"}';
select throws_ok($$select minutes_updated_at from public.events$$, '42501', null,
  'a member cannot read minutes_updated_at directly');
select isnt((select minutes_updated_at from public.event_minutes('00000000-0000-0000-0000-0000000000e1')), null,
  'a member reads minutes_updated_at through event_minutes()');
select is((select minutes_text from public.event_minutes('00000000-0000-0000-0000-0000000000e1')), 'Acords',
  'event_minutes() still returns the text');
select throws_ok($$select * from public.admin_meetings()$$, '42501', null, 'a member cannot call admin_meetings()');

-- User C (not a member): no minutes, as before.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000023","role":"authenticated"}';
select is((select count(*)::int from public.event_minutes('00000000-0000-0000-0000-0000000000e1')), 0,
  'a non-member gets no minutes row');

-- Admin: every meeting (private too), newest first, no outings.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000020","role":"authenticated"}';
select is(
  (select array_agg(id::text) from public.admin_meetings() where id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e3')),
  array['00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e1'],
  'admin_meetings() lists every meeting, newest first, and no other event type');
select is(
  (select minutes_path from public.admin_meetings() where id = '00000000-0000-0000-0000-0000000000e1'),
  '00000000-0000-0000-0000-0000000000e1/acta.pdf',
  'admin_meetings() returns the minutes for the admin');

select * from finish();
rollback;
