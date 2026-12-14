begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000041', 'esp@test.cat', '{"full_name":"Pau Organitzador"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000041';

insert into public.events (id, type, title, description, cover_path, starts_at, is_public, created_by,
    location, meeting_point, gear) values
  ('00000000-0000-0000-0000-0000000000e1', 'event', 'Sopar de socis', 'Només per a socis', 'abc/sopar.jpg',
   '2026-12-20 19:00:00+00', false, '00000000-0000-0000-0000-000000000041',
   'Local secret', 'Porta del darrere', 'Frontal');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

-- 1. RLS still hides the private event from anon...
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000000e1'),
  0, 'anon cannot read the private event row');
-- 2. ...but the preview function returns its four share fields.
select results_eq(
  $$select title, description, starts_at, cover_path
      from public.event_share_preview('00000000-0000-0000-0000-0000000000e1')$$,
  $$values ('Sopar de socis'::text, 'Només per a socis'::text, '2026-12-20 19:00:00+00'::timestamptz, 'abc/sopar.jpg'::text)$$,
  'anon gets title, description, start and cover of a private event');
-- 3. Unknown id: no rows.
select is_empty($$select * from public.event_share_preview('00000000-0000-0000-0000-0000000000ff')$$,
  'an unknown id returns no rows');
reset role;

-- 4. The function exposes exactly these four columns, nothing else.
select is(
  (select array_agg(a order by n) from unnest(
     (select proargnames from pg_proc where oid = 'public.event_share_preview(uuid)'::regprocedure))
     with ordinality as t(a, n) where n > 1),
  array['title', 'description', 'starts_at', 'cover_path']::text[],
  'only title, description, starts_at and cover_path are returned');
-- 5-6. Grants: anon and authenticated may call it, PUBLIC may not.
select ok(has_function_privilege('anon', 'public.event_share_preview(uuid)', 'execute'), 'anon can execute');
select ok(not exists (
    select 1 from pg_proc p, aclexplode(p.proacl) a
    where p.oid = 'public.event_share_preview(uuid)'::regprocedure and a.grantee = 0),
  'PUBLIC has no execute grant');

select * from finish();
rollback;
