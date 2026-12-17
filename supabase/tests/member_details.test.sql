-- The membership form's personal data (member_details) and licence choice (member_licences):
-- only the person and the admins read them; writes only through save_member_form. Fake people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000060', 'admin-md@test.cat', '{"full_name":"Admin MD"}', now()),
  ('00000000-0000-0000-0000-000000000061', 'soci-md@test.cat', '{"full_name":"Soci MD"}', now()),
  ('00000000-0000-0000-0000-000000000062', 'altre-md@test.cat', '{"full_name":"Altre MD"}', now()),
  ('00000000-0000-0000-0000-000000000063', 'nou-md@test.cat', '{"full_name":"Nou MD"}', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000060';
update public.profiles set role = 'member' where id in ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000062');
-- ...063 stays a plain user (an applicant).

-- Clients get read access only; nobody but the RPC writes.
select ok(not has_table_privilege('anon', 'public.member_details', 'select'), 'anon has no access to member_details');
select ok(not has_table_privilege('anon', 'public.member_licences', 'select'), 'anon has no access to member_licences');
select ok(not has_table_privilege('authenticated', 'public.member_details', 'insert'), 'clients cannot insert details directly');
select ok(not has_table_privilege('authenticated', 'public.member_details', 'update'), 'clients cannot update details directly');
select ok(not has_table_privilege('authenticated', 'public.member_licences', 'insert'), 'clients cannot insert licences directly');

set local role authenticated;

-- The member fills in their own form.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000061","role":"authenticated"}';
select lives_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', ' Anna ', 'Prova Exemple',
  '00000000t', '1990-05-04', '600 111 222', 'Carrer Fals 1, 08000 Enlloc', 2027, 'feec', 'B', true, true)$$,
  'a member saves their own form');
select results_eq(
  $$select first_name, last_name, id_document, birth_date, address, whatsapp from public.member_details$$,
  $$values ('Anna'::text, 'Prova Exemple'::text, '00000000T'::text, '1990-05-04'::date, 'Carrer Fals 1, 08000 Enlloc'::text, true)$$,
  'and reads it back (only their own row)');
select results_eq($$select year, federation, code from public.member_licences$$,
  $$values (2027, 'feec'::text, 'B'::text)$$, 'with the licence for the year');
select results_eq($$select full_name, phone from public.profiles where id = auth.uid()$$,
  $$values ('Soci MD'::text, '600 111 222'::text)$$, 'the phone goes to the profile; name and surnames are never joined into full_name');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'Anna', 'Prova', 'X1', '1990-05-04',
  '600111222', 'Carrer', 2027, 'feec', 'B', true, false)$$, 'P0001', 'invalid member form: consent', 'consent is required');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'Anna', 'Prova', ' ', '1990-05-04',
  '600111222', 'Carrer', 2027, null, null, true, true)$$, 'P0001', 'invalid member form: id document', 'the ID document is required');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'Anna', 'Prova', 'X1', '1990-05-04',
  'telefon', 'Carrer', 2027, null, null, true, true)$$, 'P0001', 'invalid member form: phone', 'the phone needs digits');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'Anna', 'Prova', 'X1', '1990-05-04',
  '600111222', 'Carrer', 2027, 'feec', null, true, true)$$, 'P0001', 'invalid member form: licence', 'a federation needs a code');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'Anna', 'Prova', 'X1', '2999-01-01',
  '600111222', 'Carrer', 2027, null, null, true, true)$$, 'P0001', 'invalid member form: birth date', 'no birth dates in the future');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'Anna', 'Prova', 'X1', '1990-05-04',
  '600111222', 'Carrer', 2027, null, null, null, true)$$, 'P0001', 'invalid member form: whatsapp', 'the WhatsApp answer is required');

-- Another member sees nothing and cannot write someone else's form.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000062","role":"authenticated"}';
select is((select count(*) from public.member_details)::int, 0, 'another member reads no details');
select is((select count(*) from public.member_licences)::int, 0, 'another member reads no licences');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'X', 'Y', 'Z1', '1990-01-01',
  '600111222', 'Carrer', 2027, null, null, false, true)$$, '42501', null, 'another member cannot write it');
select is((select count(*) from public.member_directory where id = '00000000-0000-0000-0000-000000000061' and full_name = 'Soci MD')::int, 1,
  'the member directory still shows only the name');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000061')::int, 0,
  'and other members cannot read the profile (phone)');
select throws_ok($$select * from public.admin_member_export(2027)$$, '42501', null, 'a member cannot export');

-- An applicant (role user) fills in the form before being a member.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000063","role":"authenticated"}';
select lives_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000063', 'Nou', 'Aspirant', 'Y0000000Z', '2001-02-03',
  '+34 600 000 000', 'Carrer Inventat 2', 2027, null, null, false, true)$$, 'an applicant saves their own form');
select is((select count(*) from public.member_details)::int, 1, 'and sees only their own row');

-- Admins read everyone's and can type in a paper form.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000060","role":"authenticated"}';
select is((select count(*) from public.member_details where user_id in ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000063'))::int, 2,
  'an admin reads every form');
select lives_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000062', 'Altre', 'Soci', 'Z9', '1980-01-01',
  '600222333', 'Carrer de Prova 3', 2027, 'fedme', 'E', false, true)$$, 'an admin saves a member''s form');
select results_eq(
  $$select id_document, birth_date, address, whatsapp, licence_year, licence_federation, licence_code
      from public.admin_member_export(2027) where id = '00000000-0000-0000-0000-000000000061'$$,
  $$values ('00000000T'::text, '1990-05-04'::date, 'Carrer Fals 1, 08000 Enlloc'::text, true, 2027, 'feec'::text, 'B'::text)$$,
  'the export carries the form and the year''s licence');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select * from public.member_details$$, '42501', null, 'anon cannot read details');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000061', 'X', 'Y', 'Z1', '1990-01-01',
  '600111222', 'Carrer', 2027, null, null, false, true)$$, '42501', null, 'anon cannot call the form RPC');

select * from finish();
rollback;
