begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

select has_column('public', 'events', 'distance_km', 'events.distance_km exists');
select has_column('public', 'events', 'elevation_gain_m', 'events.elevation_gain_m exists');
select has_column('public', 'events', 'duration_text', 'events.duration_text exists');
select has_column('public', 'events', 'level_notes', 'events.level_notes exists');
select has_column('public', 'events', 'itinerary', 'events.itinerary exists');
select has_column('public', 'events', 'price_member', 'events.price_member exists');
select has_column('public', 'events', 'price_guest', 'events.price_guest exists');
select has_column('public', 'events', 'transport', 'events.transport exists');
select has_column('public', 'events', 'guide', 'events.guide exists');

-- Fixtures: organizer member A, member B.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000031', 'oa@test.cat', '{"full_name":"Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000032', 'ob@test.cat', '{"full_name":"Altre Soci"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000032');

insert into public.events (id, type, title, starts_at, is_public, created_by, distance_km, elevation_gain_m, duration_text,
                           level_notes, itinerary, price_member, price_guest, transport, guide) values
  ('00000000-0000-0000-0000-0000000000d1', 'official_outing', 'Pedraforca', now() + interval '7 days', true,
   '00000000-0000-0000-0000-000000000031', 12.5, 1100, '6 h', 'Bona forma física',
   '[{"time":"07:00","text":"Sortida de Gósol"}]', 'Gratuït', '5 €', 'Cotxes compartits', 'Anna');

-- Anon reads the new columns of a public outing.
set local role anon;
select results_eq(
  $$select distance_km, elevation_gain_m, duration_text, level_notes, itinerary->0->>'text', price_member,
           price_guest, transport, guide
      from public.events where id = '00000000-0000-0000-0000-0000000000d1'$$,
  $$values (12.5::numeric, 1100, '6 h', 'Bona forma física', 'Sortida de Gósol', 'Gratuït', '5 €',
            'Cotxes compartits', 'Anna')$$,
  'anon can read the outing details of a public event');
reset role;

-- Check constraints.
select throws_ok($$update public.events set itinerary = '{"time":"07:00"}'
                    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'the itinerary must be a JSON array');
select throws_ok($$update public.events set distance_km = -1 where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'a negative distance is rejected');
select throws_ok($$update public.events set elevation_gain_m = -10
                    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23514', null, 'a negative elevation gain is rejected');

-- A member who did not organize the outing cannot change its details (RLS matches no rows).
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000032","role":"authenticated"}';
update public.events set guide = 'Intrús', distance_km = 1 where id = '00000000-0000-0000-0000-0000000000d1';
reset role;
select is((select guide || ' ' || distance_km from public.events where id = '00000000-0000-0000-0000-0000000000d1'),
  'Anna 12.5', 'a non-organizer cannot update the outing details');

-- The organizer can (column update grant).
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000031","role":"authenticated"}';
update public.events set guide = 'Bernat', itinerary = '[]' where id = '00000000-0000-0000-0000-0000000000d1';
reset role;
select is((select guide || ' ' || itinerary::text from public.events where id = '00000000-0000-0000-0000-0000000000d1'),
  'Bernat []', 'the organizer can update the outing details');

select * from finish();
rollback;
