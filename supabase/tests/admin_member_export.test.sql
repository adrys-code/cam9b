begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000050', 'admin-x@test.cat', '{"full_name":"Admin X"}', now()),
  ('00000000-0000-0000-0000-000000000051', 'soci-x@test.cat', '{"full_name":"Soci X"}', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000050';
update public.profiles set role = 'member', phone = '600111222', language = 'es', is_federated = true,
  licence_number = 'FEEC-1', licence_expires_on = '2027-12-31'
  where id = '00000000-0000-0000-0000-000000000051';

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000051","role":"authenticated"}';
select throws_ok($$select * from public.admin_member_export(2027)$$, '42501', null, 'a member cannot export');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000050","role":"authenticated"}';
select ok((select count(*) from public.admin_member_export(2027)) >= 2, 'an admin exports everyone');
select results_eq(
  $$select full_name, email, role::text, phone, language, is_federated, licence_number, licence_expires_on
      from public.admin_member_export(2027) where id = '00000000-0000-0000-0000-000000000051'$$,
  $$values ('Soci X'::text, 'soci-x@test.cat'::text, 'member'::text, '600111222'::text, 'es'::text, true, 'FEEC-1'::text, '2027-12-31'::date)$$,
  'with every field the import takes');
select ok((select created_at::date = current_date from public.admin_member_export(2027) where id = '00000000-0000-0000-0000-000000000051'),
  'and when they signed up');

set local role anon;
select throws_ok($$select * from public.admin_member_export(2027)$$, '42501', null, 'anon cannot export');

select * from finish();
rollback;
