begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Fixtures: member A (creator), plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000031', 'na@test.cat', '{"full_name":"Anna Creadora"}', now()),
  ('00000000-0000-0000-0000-000000000033', 'nc@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000031';

select has_column('public', 'events', 'announced_at', 'events.announced_at exists');
select col_type_is('public', 'events', 'announced_at', 'timestamp with time zone', 'announced_at is a timestamptz');

-- 1. Clients cannot write it: on insert it is cleared, and there is no update grant.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
insert into public.events (id, type, title, starts_at, is_public, created_by, announced_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'official_outing', 'Nova', now() + interval '10 days', true,
   '00000000-0000-0000-0000-000000000031', '2020-01-01');
select throws_ok(
  $$update public.events set announced_at = now() where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'the creator cannot set announced_at (no update grant)');
select throws_ok($$select announced_at from public.events$$, '42501', null,
  'a member cannot read announced_at');
select lives_ok(
  $$update public.events set title = 'Nova sortida' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'the creator still edits the event');

set local role anon;
select throws_ok($$select announced_at from public.events$$, '42501', null, 'anon cannot read announced_at');

reset role;
select is((select announced_at from public.events where id = '00000000-0000-0000-0000-0000000000a1'), null,
  'an announced_at sent on insert is cleared (only the server sets it)');

-- 2. The server claims it once (service role, as notify-new-event).
set local role service_role;
prepare claim as
  update public.events set announced_at = now()
   where id = '00000000-0000-0000-0000-0000000000a1' and announced_at is null returning id;
select results_eq('execute claim', $$values ('00000000-0000-0000-0000-0000000000a1'::uuid)$$,
  'the first claim gets the event');
select is_empty('execute claim', 'a second claim gets nothing (announced at most once)');

reset role;
-- 3. Events that existed before the column are not announced later.
select is((select count(*)::int from public.events
            where announced_at is null and id <> '00000000-0000-0000-0000-0000000000a1'), 0,
  'events that existed before the column count as announced (never announced later)');

select * from finish();
rollback;
