begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- One photo per event in the private `event-photos` bucket, under <event_id>/.
select has_column('public', 'events', 'photo_path', 'events has photo_path');
select is((select public from storage.buckets where id = 'event-photos'), false, 'the event-photos bucket is private');

-- Fixtures: admin, member A (organizer), member B, plain user C; A's public event and members-only event.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000090', 'photo-admin@test.cat', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000091', 'photo-a@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000092', 'photo-b@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000093', 'photo-c@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000092');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000090';
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000d1', 'event', 'Sopar del club', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000091'),
  ('00000000-0000-0000-0000-0000000000d2', 'event', 'Xerrada de socis', now() + interval '7 days', false,
   '00000000-0000-0000-0000-000000000091');

-- 1. The column: null by default, only a .jpg of the event's own folder.
select is((select photo_path from public.events where id = '00000000-0000-0000-0000-0000000000d1'), null,
  'a new event has no photo');
select throws_ok($$update public.events set photo_path = '00000000-0000-0000-0000-0000000000d2/a.jpg'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'the photo cannot point at another event''s folder');
select throws_ok($$update public.events set photo_path = '00000000-0000-0000-0000-0000000000d1/a.png'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'the photo must be a .jpg');

set local role authenticated;

-- 2. Writes: only the organizer or an admin, under <event id>/.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092","role":"authenticated"}';
select throws_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-0000000000d1/b.jpg')$$,
  '42501', null, 'a member who is not the organizer cannot upload the photo');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093","role":"authenticated"}';
select throws_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-0000000000d1/c.jpg')$$,
  '42501', null, 'a non-member cannot upload the photo');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000091","role":"authenticated"}';
select lives_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-0000000000d1/foto.jpg')$$,
  'the organizer uploads the photo of their event');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-0000000000d2/foto.jpg')$$,
  'the organizer uploads the photo of their members-only event');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', 'not-a-uuid/foto.jpg')$$,
  '42501', null, 'a folder that is not an event id is denied (not an error)');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-000000000091/foto.jpg')$$,
  '42501', null, 'the organizer cannot upload under their own user folder');
select lives_ok($$update public.events set photo_path = '00000000-0000-0000-0000-0000000000d1/foto.jpg'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'the organizer sets photo_path');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000090","role":"authenticated"}';
select lives_ok($$insert into storage.objects (bucket_id, name) values ('event-photos', '00000000-0000-0000-0000-0000000000d1/admin.jpg')$$,
  'an admin uploads the photo of any event');

-- Member B cannot set photo_path (RLS: nothing is updated) nor replace or delete the file.
-- storage.protect_delete blocks every direct SQL delete unless this setting is on (the Storage API
-- sets it); turn it on so the policies decide.
set local storage.allow_delete_query = 'true';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092","role":"authenticated"}';
update public.events set photo_path = null where id = '00000000-0000-0000-0000-0000000000d1';
update storage.objects set metadata = '{"x":1}'::jsonb where bucket_id = 'event-photos';
delete from storage.objects where bucket_id = 'event-photos';
reset role;
select is((select photo_path from public.events where id = '00000000-0000-0000-0000-0000000000d1'),
  '00000000-0000-0000-0000-0000000000d1/foto.jpg', 'another member cannot remove the photo');
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos' and metadata = '{"x":1}'::jsonb), 0,
  'another member cannot replace the file');
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos'), 3,
  'another member cannot delete the files');

-- 3. Reads: whoever can see the event.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos'
            and name like '00000000-0000-0000-0000-0000000000d1/%'), 2,
  'anon reads the photo of a public event');
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos'
            and name like '00000000-0000-0000-0000-0000000000d2/%'), 0,
  'anon cannot read the photo of a members-only event');
select is((select photo_path from public.events where id = '00000000-0000-0000-0000-0000000000d1'),
  '00000000-0000-0000-0000-0000000000d1/foto.jpg', 'anon reads photo_path with a public event');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos'
            and name like '00000000-0000-0000-0000-0000000000d2/%'), 0,
  'a non-member cannot read the photo of a members-only event');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos'
            and name like '00000000-0000-0000-0000-0000000000d2/%'), 1,
  'a member reads the photo of a members-only event');

-- 4. The organizer removes the photo: clears the column and deletes the file.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000091","role":"authenticated"}';
update public.events set photo_path = null where id = '00000000-0000-0000-0000-0000000000d1';
delete from storage.objects where bucket_id = 'event-photos' and name = '00000000-0000-0000-0000-0000000000d1/foto.jpg';
reset role;
select is((select photo_path from public.events where id = '00000000-0000-0000-0000-0000000000d1'), null,
  'the organizer removes the photo');
select is((select count(*)::int from storage.objects where bucket_id = 'event-photos'), 2,
  'the organizer deletes the file');

select * from finish();
rollback;
