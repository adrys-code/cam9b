begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Fixtures: organizer member A, member B (not the organizer).
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000041', 'cfa@test.cat', '{"full_name":"Pau Organitzador"}', now()),
  ('00000000-0000-0000-0000-000000000042', 'cfb@test.cat', '{"full_name":"Laia Sòcia"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000042');
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000c1', 'official_outing', 'Raquetes', now() + interval '3 days', true,
   '00000000-0000-0000-0000-000000000041');

-- 1. No point by default: the crops stay centred.
select is((select cover_focus from public.events where id = '00000000-0000-0000-0000-0000000000c1'),
  null, 'a new event has no cover focus');

-- 2-4. The point needs the photo's path and x/y between 0 and 100.
select throws_ok($$update public.events set cover_focus = '{"x": 50, "y": 30}'
    where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23514', null, 'a point without the photo path is refused');
select throws_ok($$update public.events set cover_focus = '{"path": "a.jpg", "x": 101, "y": 30}'
    where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23514', null, 'x above 100 is refused');
select throws_ok($$update public.events set cover_focus = '{"path": "a.jpg", "x": 50, "y": "top"}'
    where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23514', null, 'a non-numeric y is refused');

-- 5. The organizer sets it.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000041","role":"authenticated"}';
select lives_ok($$update public.events set cover_focus = '{"path": "u/cover.jpg", "x": 40.5, "y": 22}'
    where id = '00000000-0000-0000-0000-0000000000c1'$$,
  'the organizer sets the cover focus');

-- 6. Another member cannot (RLS: nothing is updated).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000042","role":"authenticated"}';
update public.events set cover_focus = '{"path": "x.jpg", "x": 0, "y": 0}'
  where id = '00000000-0000-0000-0000-0000000000c1';
reset role;
select is((select cover_focus->>'path' from public.events where id = '00000000-0000-0000-0000-0000000000c1'),
  'u/cover.jpg', 'another member cannot move the point');

-- 7. anon reads it with the event.
set local role anon;
select is((select (cover_focus->>'y')::numeric from public.events where id = '00000000-0000-0000-0000-0000000000c1'),
  22::numeric, 'anon reads the point of a public event');
reset role;

select * from finish();
rollback;
