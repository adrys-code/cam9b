begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- A crònica carries the place of its outing: null = inherit the event's (so moving the event's
-- destination still moves the pin), set = the crònica's own place.
select has_column('public', 'outing_reports', 'place', 'outing_reports has place');
select has_column('public', 'outing_reports', 'place_lat', 'outing_reports has place_lat');
select has_column('public', 'outing_reports', 'place_lng', 'outing_reports has place_lng');
select col_is_null('public', 'outing_reports', 'place', 'place is nullable (null = inherit)');

-- One save_report only (no overload left behind), callable by members, never by anon.
select is((select count(*)::int from pg_proc where proname = 'save_report' and pronamespace = 'public'::regnamespace),
  1, 'there is a single save_report');
select ok(not has_function_privilege('anon',
  'public.save_report(uuid, text, text, text, text[], uuid[], text, text, double precision, double precision)', 'execute'),
  'anon cannot call save_report');
select ok(has_function_privilege('authenticated',
  'public.save_report(uuid, text, text, text, text[], uuid[], text, text, double precision, double precision)', 'execute'),
  'authenticated can call save_report');

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000051', 'org-place@test.cat', '{"full_name":"Pere Organitzador"}', now()),
  ('00000000-0000-0000-0000-000000000052', 'other-place@test.cat', '{"full_name":"Laia Sòcia"}', now());
update public.profiles set role = 'member'
 where id in ('00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000052');
insert into public.events (id, type, title, starts_at, is_public, created_by, destination, destination_lat, destination_lng) values
  ('00000000-0000-0000-0000-0000000000a1', 'official_outing', 'Pedraforca', now() - interval '1 day', true,
   '00000000-0000-0000-0000-000000000051', 'Pedraforca', 42.2393, 1.7036);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","role":"authenticated"}';

-- The old 7-argument calls still work and leave the crònica inheriting.
select lives_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Cim!', null, null, '{}', '{}', '')$$,
  'save_report without a place still works');
select is((select row(place, place_lat, place_lng)::text from public.outing_reports
            where event_id = '00000000-0000-0000-0000-0000000000a1'),
  row(null::text, null::float8, null::float8)::text, 'without a place the crònica inherits (all null)');

select lives_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Cim!', null, null, '{}', '{}', '',
      p_place => '  Pedraforca, canal nord ', p_place_lat => 42.25, p_place_lng => 1.71)$$,
  'the organizer saves a place of the crònica''s own');
select is((select row(place, place_lat, place_lng)::text from public.outing_reports
            where event_id = '00000000-0000-0000-0000-0000000000a1'),
  row('Pedraforca, canal nord'::text, 42.25::float8, 1.71::float8)::text, 'the place is stored, trimmed');

select lives_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Cim!', null, null, '{}', '{}', '', null, null, null)$$,
  'saving with a null place clears the override');
select is((select row(place, place_lat, place_lng)::text from public.outing_reports
            where event_id = '00000000-0000-0000-0000-0000000000a1'),
  row(null::text, null::float8, null::float8)::text, 'back to inheriting the event place');

select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Cim!', null, null, '{}', '{}', '', 'x', 42.25, null)$$,
  '23514', null, 'a lat without a lng is refused');
select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Cim!', null, null, '{}', '{}', '', 'x', 95, 1)$$,
  '23514', null, 'a latitude out of range is refused');
select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Cim!', null, null, '{}', '{}', '', 'x', 42, 190)$$,
  '23514', null, 'a longitude out of range is refused');

-- Only the organizer (or an admin) writes the crònica, place included.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000052","role":"authenticated"}';
select throws_ok(
  $$select public.save_report('00000000-0000-0000-0000-0000000000a1', 'Meu', null, null, '{}', '{}', '', 'Cadí', 42.28, 1.68)$$,
  '42501', null, 'another member cannot set the crònica place');

-- Anyone who sees the crònica sees its place (the "On hem estat" map, anon included).
reset role;
update public.outing_reports set place = 'Canal nord', place_lat = 42.25, place_lng = 1.71
 where event_id = '00000000-0000-0000-0000-0000000000a1';
set local role anon;
select is((select place from public.outing_reports where event_id = '00000000-0000-0000-0000-0000000000a1'),
  'Canal nord', 'anon reads the place of a public crònica');
select is((select r.place_lat from public.events e join public.outing_reports r on r.event_id = e.id
            where e.id = '00000000-0000-0000-0000-0000000000a1'),
  42.25::float8, 'anon reads the place pin next to the event');

select * from finish();
rollback;
