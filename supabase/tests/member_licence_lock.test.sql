-- The year's licence is chosen in the profile's Quota tab (save_member_licence) and is locked once
-- that year's fee is paid (admins can still change it). The Fitxa saves only the personal data
-- (save_member_form with p_year null leaves the licence alone). Fake people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000070', 'admin-ll@test.cat', '{"full_name":"Admin LL"}', now()),
  ('00000000-0000-0000-0000-000000000071', 'soci-ll@test.cat', '{"full_name":"Soci LL"}', now()),
  ('00000000-0000-0000-0000-000000000072', 'altre-ll@test.cat', '{"full_name":"Altre LL"}', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000070';
update public.profiles set role = 'member' where id in ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000072');

select ok(not has_function_privilege('anon', 'public.save_member_licence(uuid, int, text, text)', 'execute'), 'anon cannot choose a licence');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000071","role":"authenticated"}';

-- The Fitxa: personal data only, no licence row is made.
select lives_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000071', 'Anna', 'Prova', 'X1', '1990-05-04',
  '600111222', 'Carrer Fals 1', null, null, null, true, true)$$, 'the Fitxa saves without a year');
select is((select count(*) from public.member_licences)::int, 0, 'and leaves the licence alone');

-- The Quota tab: the choice, changeable while unpaid.
select lives_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000071', 2027, 'feec', 'A')$$, 'a member chooses their licence');
select lives_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000071', 2027, null, null)$$, 'and changes it to club only');
select lives_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000071', 2027, 'fedme', 'C')$$, 'and back to a licence');
select results_eq($$select year, federation, code from public.member_licences$$, $$values (2027, 'fedme'::text, 'C'::text)$$, 'the last choice is kept');
select throws_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000071', 2027, 'feec', null)$$,
  'P0001', 'invalid member form: licence', 'a federation needs a code');
select throws_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000072', 2027, 'feec', 'A')$$,
  '42501', null, 'nobody chooses someone else''s licence');

-- Paid: locked for the member, both through the Quota tab and through the old form call.
reset role;
insert into public.membership_fees (user_id, year, paid_on) values ('00000000-0000-0000-0000-000000000071', 2027, '2026-12-17');
set local role authenticated;
select throws_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000071', 2027, 'feec', 'A')$$,
  'P0001', 'licence locked', 'once paid the member cannot change it');
select throws_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000071', 'Anna', 'Prova', 'X1', '1990-05-04',
  '600111222', 'Carrer Fals 1', 2027, null, null, true, true)$$, 'P0001', 'licence locked', 'nor through the whole form');
select lives_ok($$select public.save_member_form('00000000-0000-0000-0000-000000000071', 'Anna', 'Prova', 'X1', '1990-05-04',
  '600111222', 'Carrer Fals 2', 2027, 'fedme', 'C', true, true)$$, 'the whole form with the same licence still saves');

-- An admin still can (the junta fixes a mistake).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000070","role":"authenticated"}';
select lives_ok($$select public.save_member_licence('00000000-0000-0000-0000-000000000071', 2027, 'feec', 'B')$$, 'an admin changes a paid licence');

select * from finish();
rollback;
