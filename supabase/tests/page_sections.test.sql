begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Fixtures: admin A, member B.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000051', 'psa@test.cat', '{"full_name":"Anna Admin"}', now()),
  ('00000000-0000-0000-0000-000000000052', 'psb@test.cat', '{"full_name":"Biel Soci"}', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000051';
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000052';

-- 1-6. Shape checks.
select throws_ok($$insert into public.page_sections (address) values ('Portada vine')$$,
  '23514', null, 'an address must be "<page>/<section>" in lower case');
select throws_ok($$insert into public.page_sections (address, bg) values ('portada/vine', 'red')$$,
  '23514', null, 'only paper, ink, mustard or photo backgrounds');
select throws_ok($$insert into public.page_sections (address, cols) values ('portada/vine', 3)$$,
  '23514', null, 'one or two columns');
select throws_ok($$insert into public.page_sections (address, texts) values ('portada/vine', '{"fr": {"title": "x"}}')$$,
  '23514', null, 'texts only in ca and es');
select throws_ok($$insert into public.page_sections (address, texts) values ('portada/vine', jsonb_build_object('ca', jsonb_build_object('title', repeat('x', 41))))$$,
  '23514', null, 'a title longer than 40 characters is refused');
select throws_ok($$insert into public.page_sections (address, photos) values ('portada/vine',
    '[{"path":"a","x":1,"y":1},{"path":"b","x":1,"y":1},{"path":"c","x":1,"y":1},{"path":"d","x":1,"y":1}]')$$,
  '23514', null, 'at most three photos');
-- The home's social-media grid holds six tiles: up to six photos there, never seven.
select lives_ok($$insert into public.page_sections (address, photos) values ('portada/xarxes',
    '[{"path":"a","x":1,"y":1},{"path":"b","x":1,"y":1},{"path":"c","x":1,"y":1},{"path":"d","x":1,"y":1},{"path":"e","x":1,"y":1},{"path":"f","x":1,"y":1}]')$$,
  'the social-media grid takes six photos');
select throws_ok($$update public.page_sections set photos =
    '[{"path":"a","x":1,"y":1},{"path":"b","x":1,"y":1},{"path":"c","x":1,"y":1},{"path":"d","x":1,"y":1},{"path":"e","x":1,"y":1},{"path":"f","x":1,"y":1},{"path":"g","x":1,"y":1}]'
    where address = 'portada/xarxes'$$,
  '23514', null, 'but not seven');
select throws_ok($$insert into public.page_sections (address, photos) values ('portada/vine', '[{"path":"a","x":101,"y":1}]')$$,
  '23514', null, 'a focal point lies within the photo');

-- 8. The admin saves a section; who and when are stamped by the database.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","role":"authenticated"}';
select lives_ok($$insert into public.page_sections (address, texts, cols, bg, photos) values
    ('portada/vine', '{"ca": {"title": "Vine!", "label": ""}}', 2, 'photo', '[{"path":"u/a.jpg","x":40,"y":20.5}]')$$,
  'an admin saves a section');
-- 9. Upsert (PostgREST on conflict sets every column, address included).
select lives_ok($$insert into public.page_sections (address, texts, cols, bg, photos) values
    ('portada/vine', '{"ca": {"title": "Vine ja!"}}', null, 'ink', null)
    on conflict (address) do update set address = excluded.address, texts = excluded.texts,
      cols = excluded.cols, bg = excluded.bg, photos = excluded.photos$$,
  'an admin updates it with an upsert');
reset role;
select is((select updated_by from public.page_sections where address = 'portada/vine'),
  '00000000-0000-0000-0000-000000000051'::uuid, 'updated_by is the admin who saved it');

-- 11-12. A member cannot write.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000052","role":"authenticated"}';
select throws_ok($$insert into public.page_sections (address) values ('portada/qui-som')$$,
  '42501', null, 'a member cannot add a section');
update public.page_sections set bg = 'paper' where address = 'portada/vine';
delete from public.page_sections where address = 'portada/vine';
reset role;
select is((select bg from public.page_sections where address = 'portada/vine'), 'ink', 'a member cannot change or delete it');

-- 13-14. Visitors read it, but not who edited it.
set local role anon;
select is((select texts #>> '{ca,title}' from public.page_sections where address = 'portada/vine'), 'Vine ja!', 'anon reads the saved texts');
select throws_ok($$select updated_by from public.page_sections$$, '42501', null, 'anon cannot read who edited it');
select throws_ok($$insert into public.page_sections (address) values ('portada/x')$$, '42501', null, 'anon cannot write');
reset role;

-- 16. "Tornar a l'original": the admin deletes the row.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","role":"authenticated"}';
delete from public.page_sections where address = 'portada/vine';
reset role;
select is((select count(*)::int from public.page_sections where address = 'portada/vine'), 0, 'an admin restores the original by deleting the row');

select * from finish();
rollback;
