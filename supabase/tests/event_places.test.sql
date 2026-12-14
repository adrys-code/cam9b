begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures: organizer member A, member B (not the organizer).
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000031', 'pla@test.cat', '{"full_name":"Pau Organitzador"}', now()),
  ('00000000-0000-0000-0000-000000000032', 'plb@test.cat', '{"full_name":"Laia Sòcia"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000032');

insert into public.events (id, type, title, starts_at, is_public, created_by, location,
    location_lat, location_lng, meeting_lat, meeting_lng, destination_lat, destination_lng, track_url) values
  ('00000000-0000-0000-0000-0000000000a1', 'event', 'Festa a la Masia', now() + interval '3 days', true,
   '00000000-0000-0000-0000-000000000031', 'Masia de la Guineueta', 41.441, 2.170, null, null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a2', 'official_outing', 'Pedraforca', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000031', '', null, null, 41.437, 2.166, 42.239, 1.702,
   'https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678'),
  ('00000000-0000-0000-0000-0000000000a3', 'event', 'Sopar de socis', now() + interval '3 days', false,
   '00000000-0000-0000-0000-000000000031', 'Local', null, null, null, null, null, null, null);

-- 1-3. anon reads the coordinates and the track of a public event.
set local role anon;
select is((select location_lat from public.events where id = '00000000-0000-0000-0000-0000000000a1'),
  41.441::double precision, 'anon reads location_lat of a public event');
select is((select array[meeting_lat, meeting_lng, destination_lat, destination_lng]
    from public.events where id = '00000000-0000-0000-0000-0000000000a2'),
  array[41.437, 2.166, 42.239, 1.702]::double precision[], 'anon reads meeting and destination pins');
select is((select track_url from public.events where id = '00000000-0000-0000-0000-0000000000a2'),
  'https://ca.wikiloc.com/rutes-senderisme/pedraforca-12345678', 'anon reads the track URL');
reset role;

-- 4-8. Checks: pairs, ranges, track URL and path.
select throws_ok($$update public.events set location_lat = 41.4, location_lng = null
    where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a latitude without longitude is refused');
select throws_ok($$update public.events set meeting_lat = 91, meeting_lng = 2
    where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a latitude above 90 is refused');
select throws_ok($$update public.events set destination_lat = 42, destination_lng = -181
    where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a longitude below -180 is refused');
select throws_ok($$update public.events set track_url = 'http://example.com/track'
    where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a non-Wikiloc track URL is refused');
select lives_ok($$update public.events set location_lat = null, location_lng = null
    where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'a pin can be cleared');

-- 9. The organizer can update the new columns.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
select lives_ok($$update public.events set meeting_lat = 41.5, meeting_lng = 2.2,
    track_path = '00000000-0000-0000-0000-0000000000a2/ruta.gpx'
    where id = '00000000-0000-0000-0000-0000000000a2'$$,
  'the organizer sets a pin and the GPX path');

-- 10-11. GPX storage: the organizer uploads under the event folder; .gpx only.
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values
    ('tracks', '00000000-0000-0000-0000-0000000000a2/ruta.gpx', '00000000-0000-0000-0000-000000000031')$$,
  'the organizer uploads a GPX for their outing');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values
    ('tracks', '00000000-0000-0000-0000-0000000000a2/ruta.exe', '00000000-0000-0000-0000-000000000031')$$,
  '42501', null, 'only .gpx files are accepted');

-- 12. Another member cannot upload to someone else's outing.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}';
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values
    ('tracks', '00000000-0000-0000-0000-0000000000a2/altra.gpx', '00000000-0000-0000-0000-000000000032')$$,
  '42501', null, 'a member who is not the organizer cannot upload a track');

-- 13-14. Read: anon sees the GPX of a public outing, not of a private event.
reset role;
insert into storage.objects (bucket_id, name) values
  ('tracks', '00000000-0000-0000-0000-0000000000a3/privat.gpx');
set local request.jwt.claims = '{"role":"anon"}';
set local role anon;
select is((select count(*)::int from storage.objects
    where bucket_id = 'tracks' and name like '00000000-0000-0000-0000-0000000000a2/%'),
  1, 'anon can read the GPX of a public outing');
select is((select count(*)::int from storage.objects
    where bucket_id = 'tracks' and name like '00000000-0000-0000-0000-0000000000a3/%'),
  0, 'anon cannot read the GPX of a private event');

-- 15. Bucket limits.
reset role;
select is((select file_size_limit from storage.buckets where id = 'tracks'), 2097152::bigint,
  'the tracks bucket is limited to 2 MB');

select * from finish();
rollback;
