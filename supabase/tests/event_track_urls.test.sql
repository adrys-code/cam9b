begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Several Wikiloc links per event (events.track_urls); track_url mirrors the first for older apps.
select has_column('public', 'events', 'track_urls', 'events has track_urls');
select col_not_null('public', 'events', 'track_urls', 'track_urls is never null (empty list)');

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000061', 'org-links@test.cat', '{"full_name":"Pere Organitzador"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-000000000061';
insert into public.events (id, type, title, starts_at, is_public, created_by, track_url) values
  ('00000000-0000-0000-0000-0000000000b1', 'official_outing', 'Pica', now() + interval '3 day', true,
   '00000000-0000-0000-0000-000000000061', 'https://ca.wikiloc.com/rutes/pica-1');

select is((select track_urls from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  array['https://ca.wikiloc.com/rutes/pica-1'], 'an insert with only track_url (older app) starts the list');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","role":"authenticated"}';

select lives_ok(
  $$update public.events set track_urls = array['https://ca.wikiloc.com/rutes/pica-2', 'https://es.wikiloc.com/rutas/pica-3']
     where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'the organizer saves two links');
select is((select track_url from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  'https://ca.wikiloc.com/rutes/pica-2', 'track_url follows the first link');

select lives_ok(
  $$update public.events set track_url = 'https://www.wikiloc.com/x/pica-9' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'an older app writes track_url');
select is((select track_urls from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  array['https://www.wikiloc.com/x/pica-9', 'https://es.wikiloc.com/rutas/pica-3'], 'it replaces the first link only');

select lives_ok(
  $$update public.events set track_urls = '{}' where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'the organizer clears the links');
select is((select track_url from public.events where id = '00000000-0000-0000-0000-0000000000b1'),
  null, 'no links: no track_url');

select throws_ok(
  $$update public.events set track_urls = array['https://example.com/pica'] where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '23514', null, 'only Wikiloc links');

reset role;
set local role anon;
select lives_ok($$select track_urls from public.events limit 1$$, 'anon reads the links of public events');

select * from finish();
rollback;
