begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Several GPX tracks per event: event_tracks rows point at files of the private `tracks` bucket.
select has_table('public', 'event_tracks', 'event_tracks exists');
select col_is_pk('public', 'event_tracks', 'id', 'id is the primary key');
select fk_ok('public', 'event_tracks', 'event_id', 'public', 'events', 'id', 'event_id references events');
select has_column('public', 'event_tracks', 'path', 'event_tracks has path');
select has_column('public', 'event_tracks', 'name', 'event_tracks has name');
select has_column('public', 'event_tracks', 'position', 'event_tracks has position');
select has_column('public', 'event_tracks', 'created_at', 'event_tracks has created_at');
select has_column('public', 'events', 'track_path', 'events.track_path is kept for older app versions');

-- Fixtures: member A (organizer), member B, a public and a members-only outing of A.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000071', 'org-tracks@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000072', 'other-tracks@test.cat', '{"full_name":"Bernat Soci"}', now());
update public.profiles set role = 'member'
 where id in ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000072');
insert into public.events (id, type, title, starts_at, is_public, created_by, track_path) values
  ('00000000-0000-0000-0000-0000000000b1', 'official_outing', 'Pica d''Estats', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000071', null),
  ('00000000-0000-0000-0000-0000000000b2', 'private_outing', 'Sortida privada', now() + interval '7 days', false,
   '00000000-0000-0000-0000-000000000071', null),
  -- A legacy event with a single GPX in events.track_path (before event_tracks).
  ('00000000-0000-0000-0000-0000000000b3', 'official_outing', 'Pedraforca', now() - interval '7 days', true,
   '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-0000000000b3/Pedraforca-Canal.gpx');
insert into public.event_tracks (event_id, path, name, position) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/pujada.gpx', 'Pujada', 0),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/baixada.gpx', 'Baixada', 1),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2/privat.gpx', 'Privat', 0);

-- 1. The migration copy: every legacy track_path becomes a first track named after its file, once.
select lives_ok($$select public.copy_legacy_event_tracks()$$, 'the legacy copy runs');
select results_eq(
  $$select path, name, position from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b3'$$,
  $$values ('00000000-0000-0000-0000-0000000000b3/Pedraforca-Canal.gpx'::text, 'Pedraforca-Canal'::text, 0)$$,
  'a legacy track_path is copied as track 0, named after the file without .gpx');
select lives_ok($$select public.copy_legacy_event_tracks()$$, 'the copy can run again');
select is((select count(*)::int from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b3'), 1,
  'running it again copies nothing twice');
select is((select count(*)::int from public.events e
            where e.track_path is not null
              and not exists (select 1 from public.event_tracks t where t.event_id = e.id and t.path = e.track_path)),
  0, 'every events.track_path has its event_tracks row');
select ok(not has_function_privilege('anon', 'public.copy_legacy_event_tracks()', 'execute')
       and not has_function_privilege('authenticated', 'public.copy_legacy_event_tracks()', 'execute'),
  'the copy is not callable from the app');

-- 2. The name defaults to the file name; a row must point at a file of its own event.
insert into public.event_tracks (event_id, path, position) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/Vall-Ferrera.gpx', 2);
select is((select name from public.event_tracks where path = '00000000-0000-0000-0000-0000000000b1/Vall-Ferrera.gpx'),
  'Vall-Ferrera', 'without a name, the file name without .gpx');
select throws_ok(
  $$insert into public.event_tracks (event_id, path, name) values
      ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2/privat.gpx', 'x')$$,
  '23514', null, 'a track cannot point at another event''s file');
select throws_ok(
  $$insert into public.event_tracks (event_id, path, name) values
      ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/pujada.gpx', 'x')$$,
  '23505', null, 'the same file is not listed twice');
delete from public.event_tracks where path = '00000000-0000-0000-0000-0000000000b1/Vall-Ferrera.gpx';

-- 3. Reads: whoever can see the event.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b1'), 2,
  'anon reads the tracks of a public event');
select is((select count(*)::int from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b2'), 0,
  'anon cannot read the tracks of a members-only event');
select throws_ok(
  $$insert into public.event_tracks (event_id, path, name) values
      ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/anon.gpx', 'x')$$,
  '42501', null, 'anon cannot add a track');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000072","role":"authenticated"}';
select is((select count(*)::int from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b2'), 1,
  'a member reads the tracks of a members-only event');

-- 4. Writes: a member who is not the organizer cannot add, rename or remove.
select throws_ok(
  $$insert into public.event_tracks (event_id, path, name) values
      ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/b.gpx', 'B')$$,
  '42501', null, 'a non-organizer cannot add a track');
update public.event_tracks set name = 'Hack' where event_id = '00000000-0000-0000-0000-0000000000b1';
delete from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b1';
set local role postgres;
select is((select string_agg(name, ',' order by position) from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b1'),
  'Pujada,Baixada', 'a non-organizer cannot rename or remove tracks');

-- The organizer adds, renames, reorders and removes.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000071","role":"authenticated"}';
select lives_ok(
  $$insert into public.event_tracks (event_id, path, name, position) values
      ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1/variant.gpx', 'Variant', 2)$$,
  'the organizer adds a track');
select lives_ok(
  $$update public.event_tracks set name = 'Pujada pel refugi', position = 1
     where path = '00000000-0000-0000-0000-0000000000b1/pujada.gpx'$$,
  'the organizer renames and moves a track');
select lives_ok(
  $$delete from public.event_tracks where path = '00000000-0000-0000-0000-0000000000b1/baixada.gpx'$$,
  'the organizer removes a track');
select is((select string_agg(name, ',' order by position) from public.event_tracks where event_id = '00000000-0000-0000-0000-0000000000b1'),
  'Pujada pel refugi,Variant', 'the organizer''s changes are stored');
select throws_ok(
  $$update public.event_tracks set path = '00000000-0000-0000-0000-0000000000b1/other.gpx'
     where path = '00000000-0000-0000-0000-0000000000b1/variant.gpx'$$,
  '42501', null, 'the file of a track cannot be changed (only its name and position)');

-- 5. Storage: the organizer can keep several GPX files of the same event.
select lives_ok($$insert into storage.objects (bucket_id, name) values ('tracks', '00000000-0000-0000-0000-0000000000b1/one.gpx')$$,
  'the organizer uploads a first GPX');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('tracks', '00000000-0000-0000-0000-0000000000b1/two.gpx')$$,
  'and a second one next to it');
select is((select count(*)::int from storage.objects where bucket_id = 'tracks' and name like '00000000-0000-0000-0000-0000000000b1/%'),
  2, 'both files are there');

select * from finish();
rollback;
