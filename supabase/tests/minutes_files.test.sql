begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Fixtures: admin, member A (organizer), member B, plain user C.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000010', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-000000000011', 'a@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000012', 'b@test.cat', '{"full_name":"Bernat Soci"}', now()),
  ('00000000-0000-0000-0000-000000000013', 'c@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012');

-- A's meeting (m1) and A's outing (o1).
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'meeting', 'Assemblea', now() - interval '1 day', true,
   '00000000-0000-0000-0000-000000000011'),
  ('00000000-0000-0000-0000-0000000000f2', 'official_outing', 'Sortida', now() - interval '1 day', true,
   '00000000-0000-0000-0000-000000000011');

-- The bucket stays private.
select is((select public from storage.buckets where id = 'minutes'), false, 'the minutes bucket is private');

set local role authenticated;

-- 1. Writes: only the organizer or an admin, under <meeting id>/.
-- Member B (not the organizer).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select throws_ok($$insert into storage.objects (bucket_id, name) values ('minutes', '00000000-0000-0000-0000-0000000000f1/b.pdf')$$,
  '42501', null, 'a member who is not the organizer cannot upload minutes');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('minutes', '00000000-0000-0000-0000-000000000012/b.pdf')$$,
  '42501', null, 'a member cannot upload minutes under their own folder any more');

-- User C (not a member).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select throws_ok($$insert into storage.objects (bucket_id, name) values ('minutes', '00000000-0000-0000-0000-0000000000f1/c.pdf')$$,
  '42501', null, 'a non-member cannot upload minutes');

-- Organizer A.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select lives_ok($$insert into storage.objects (bucket_id, name) values ('minutes', '00000000-0000-0000-0000-0000000000f1/acta.pdf')$$,
  'the organizer uploads the minutes of their meeting');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('minutes', '00000000-0000-0000-0000-0000000000f2/acta.pdf')$$,
  '42501', null, 'minutes cannot be uploaded for an event that is not a meeting');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('minutes', 'not-a-uuid/acta.pdf')$$,
  '42501', null, 'a folder that is not an event id is denied (not an error)');

-- Admin.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000010","role":"authenticated"}';
select lives_ok($$insert into storage.objects (bucket_id, name) values ('minutes', '00000000-0000-0000-0000-0000000000f1/admin.jpg')$$,
  'an admin uploads the minutes of any meeting');

-- 2. Reads: members and admins see the objects, non-members do not.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'minutes'), 2, 'a member can read the minutes files');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'minutes'), 0, 'a non-member cannot read the minutes files');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000010","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'minutes'), 2, 'an admin can read the minutes files');

-- 3. Updates by someone else touch nothing.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
update storage.objects set metadata = '{"x":1}'::jsonb where bucket_id = 'minutes';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'minutes' and metadata = '{"x":1}'::jsonb),
  0, 'a member who is not the organizer cannot update minutes files');
set local role authenticated;

-- 4. set_minutes_path rules.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select throws_ok($$select public.set_minutes_path('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1/acta.pdf')$$,
  '42501', null, 'a member who is not the organizer cannot set the minutes file');
select throws_ok($$update public.events set minutes_path = '00000000-0000-0000-0000-0000000000f1/acta.pdf' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '42501', null, 'minutes_path cannot be written directly');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
select throws_ok($$update public.events set minutes_path = '00000000-0000-0000-0000-0000000000f1/acta.pdf' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '42501', null, 'not even by the organizer');
select throws_ok($$select public.set_minutes_path('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2/acta.pdf')$$,
  '42501', null, 'an event that is not a meeting has no minutes file');
select throws_ok($$select public.set_minutes_path('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000011/acta.pdf')$$,
  '22023', null, 'the path must be under the meeting folder');
select throws_ok($$select public.set_minutes_path('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1/missing.pdf')$$,
  '22023', null, 'the path must be an uploaded file');
select is(public.set_minutes_path('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1/acta.pdf'),
  null, 'the organizer sets the minutes file');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
select is((select minutes_path from public.event_minutes('00000000-0000-0000-0000-0000000000f1')),
  '00000000-0000-0000-0000-0000000000f1/acta.pdf', 'members read the minutes path');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000010","role":"authenticated"}';
select is(public.set_minutes_path('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1/admin.jpg'),
  '00000000-0000-0000-0000-0000000000f1/acta.pdf', 'an admin replaces it and gets the previous path back');
select is(public.set_minutes_path('00000000-0000-0000-0000-0000000000f1', null),
  '00000000-0000-0000-0000-0000000000f1/admin.jpg', 'null clears the minutes file');

-- 5. Deletes: only the organizer or an admin. storage.protect_delete blocks every direct SQL delete
-- unless this setting is on (the Storage API sets it); turn it on so the policies decide.
set local storage.allow_delete_query = 'true';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}';
delete from storage.objects where bucket_id = 'minutes';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'minutes'), 2,
  'a member who is not the organizer cannot delete minutes files');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}';
delete from storage.objects where bucket_id = 'minutes' and name = '00000000-0000-0000-0000-0000000000f1/acta.pdf';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'minutes'), 1,
  'the organizer deletes a minutes file of their meeting');

select * from finish();
rollback;
