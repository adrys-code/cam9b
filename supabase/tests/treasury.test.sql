begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- Fixtures: the admin (seeded email), a member and a plain user. Obviously fake amounts only.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000ea', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000000e1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000000e2', 'carla@test.cat', '{"full_name":"Carla Usuària"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-0000000000e1';
-- Start from empty treasury and fee tables (rolled back at the end), so local data cannot skew counts.
delete from public.treasury_movements;
delete from public.treasury_settings;
delete from public.membership_fees;
delete from public.membership_fee_years;

insert into public.treasury_movements (id, occurred_on, kind, amount_cents, concept, category) values
  ('00000000-0000-0000-0000-0000000000f1', '2026-06-14', 'income', 12345, 'Festa de prova', 'events');
insert into public.treasury_settings (start_year, opening_balance_cents) values (2026, 1000);

-- Fee records: one fee year with an amount (2026) and one without (2027), plus an unrelated year.
insert into public.membership_fee_years (year, amount_cents) values (2026, 1111);
insert into public.membership_fees (user_id, year, paid_on) values
  ('00000000-0000-0000-0000-0000000000e1', 2026, '2026-01-10'),
  ('00000000-0000-0000-0000-0000000000ea', 2026, '2026-01-10'),
  ('00000000-0000-0000-0000-0000000000e2', 2026, '2026-02-03'),
  ('00000000-0000-0000-0000-0000000000e1', 2027, '2026-12-20');

-- 1-9. Anonymous visitors: no access at all.
set local role anon;
select throws_ok($$select count(*) from public.treasury_movements$$, '42501', null, 'anon cannot read movements');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category)
  values ('2026-01-01', 'expense', 100, 'x', 'other')$$, '42501', null, 'anon cannot add movements');
select throws_ok($$update public.treasury_movements set amount_cents = 1$$, '42501', null, 'anon cannot edit movements');
select throws_ok($$delete from public.treasury_movements$$, '42501', null, 'anon cannot delete movements');
select throws_ok($$select count(*) from public.treasury_settings$$, '42501', null, 'anon cannot read the opening balance');
select throws_ok($$update public.treasury_settings set opening_balance_cents = 0$$, '42501', null, 'anon cannot change the opening balance');
select throws_ok($$select * from public.treasury_fee_income()$$, '42501', null, 'anon cannot read fee income');
select is((select count(*)::int from storage.objects where bucket_id = 'treasury-receipts'), 0, 'anon sees no receipts');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('treasury-receipts', '2026/anon.pdf')$$,
  '42501', null, 'anon cannot upload a receipt');

-- 10-20. A member (not admin): no access either.
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select is((select count(*)::int from public.treasury_movements), 0, 'a member reads no movements');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category)
  values ('2026-01-01', 'expense', 100, 'x', 'other')$$, '42501', null, 'a member cannot add movements');
update public.treasury_movements set amount_cents = 1;
delete from public.treasury_movements;
select is((select count(*)::int from public.treasury_settings), 0, 'a member reads no opening balance');
select throws_ok($$insert into public.treasury_settings (start_year, opening_balance_cents) values (2020, 5)$$,
  '42501', null, 'a member cannot set the opening balance');
update public.treasury_settings set opening_balance_cents = 0;
select throws_ok($$select * from public.treasury_fee_income()$$, '42501', 'not allowed', 'a member cannot read fee income');
select is((select count(*)::int from storage.objects where bucket_id = 'treasury-receipts'), 0, 'a member sees no receipts');
select throws_ok($$insert into storage.objects (bucket_id, name, owner) values ('treasury-receipts', '2026/member.pdf', auth.uid())$$,
  '42501', null, 'a member cannot upload a receipt');

-- A plain user (signed in, not a member).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
select is((select count(*)::int from public.treasury_movements), 0, 'a plain user reads no movements');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category)
  values ('2026-01-01', 'expense', 100, 'x', 'other')$$, '42501', null, 'a plain user cannot add movements');
select throws_ok($$select * from public.treasury_fee_income()$$, '42501', 'not allowed', 'a plain user cannot read fee income');
update public.treasury_movements set concept = 'hacked';

-- Nothing changed behind RLS (updates and deletes above silently touched 0 rows).
reset role;
select is((select amount_cents from public.treasury_movements where id = '00000000-0000-0000-0000-0000000000f1'), 12345,
  'non-admin updates and deletes left the movement untouched');
select is((select concept from public.treasury_movements where id = '00000000-0000-0000-0000-0000000000f1'), 'Festa de prova',
  'the concept is untouched too');
select is((select opening_balance_cents from public.treasury_settings), 1000, 'the opening balance is untouched');

-- 23-43. The admin.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ea","role":"authenticated"}';
select is((select count(*)::int from public.treasury_movements), 1, 'the admin reads movements');
select lives_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category, notes)
  values ('2026-03-01', 'expense', 2500, 'Cordes de prova', 'material', 'nota')$$,
  'the admin adds an expense');
select is((select created_by from public.treasury_movements where concept = 'Cordes de prova'),
  '00000000-0000-0000-0000-0000000000ea'::uuid, 'created_by is the admin');
select is((select updated_by from public.treasury_movements where concept = 'Cordes de prova'),
  '00000000-0000-0000-0000-0000000000ea'::uuid, 'updated_by starts as the creator');
select lives_ok($$update public.treasury_movements set amount_cents = 3000, concept = 'Cordes'
  where id = '00000000-0000-0000-0000-0000000000f1'$$, 'the admin edits a movement');
select is((select updated_by from public.treasury_movements where id = '00000000-0000-0000-0000-0000000000f1'),
  '00000000-0000-0000-0000-0000000000ea'::uuid, 'an edit records who changed it last');
select throws_ok($$update public.treasury_movements set created_by = null where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '42501', null, 'the audit columns cannot be written directly');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category)
  values ('2026-01-01', 'income', 4000, 'Quota', 'fees')$$, '23514', null,
  'member fees cannot be typed in as movements (they come from the fee records)');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category)
  values ('2026-01-01', 'income', 0, 'Zero', 'other')$$, '23514', null, 'amounts are positive');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category)
  values ('2026-01-01', 'income', 100, '   ', 'other')$$, '23514', null, 'a concept is required');
select throws_ok($$insert into public.treasury_movements (occurred_on, kind, amount_cents, concept, category, receipt_path)
  values ('2026-01-01', 'income', 100, 'x', 'other', '../avatars/x.jpg')$$, '23514', null, 'receipt paths are checked');
select lives_ok($$delete from public.treasury_movements where concept = 'Cordes de prova'$$, 'the admin deletes a movement');
select is((select count(*)::int from public.treasury_movements), 1, 'the movement is gone');

select lives_ok($$update public.treasury_settings set start_year = 2025, opening_balance_cents = -500$$,
  'the admin edits the opening balance (it may be negative)');
select is((select updated_by from public.treasury_settings), '00000000-0000-0000-0000-0000000000ea'::uuid,
  'the opening balance records who changed it');
select throws_ok($$insert into public.treasury_settings (start_year, opening_balance_cents) values (2024, 1)$$,
  '23505', null, 'there is a single opening balance');

select results_eq(
  $$select paid_on, fee_year, member_name, amount_cents from public.treasury_fee_income() order by paid_on, fee_year, member_name$$,
  $$values ('2026-01-10'::date, 2026, 'Admin', 1111::bigint), ('2026-01-10'::date, 2026, 'Anna Sòcia', 1111::bigint),
           ('2026-02-03'::date, 2026, 'Carla Usuària', 1111::bigint), ('2026-12-20'::date, 2027, 'Anna Sòcia', null::bigint)$$,
  'fee income: one line per payment, with who paid and that year''s fee (null when it has no amount)');

select lives_ok($$insert into storage.objects (bucket_id, name, owner) values ('treasury-receipts', '2026/receipt.pdf', auth.uid())$$,
  'the admin uploads a receipt');
select is((select count(*)::int from storage.objects where bucket_id = 'treasury-receipts' and name = '2026/receipt.pdf'), 1, 'the admin reads receipts');

reset role;
select is((select public from storage.buckets where id = 'treasury-receipts'), false, 'the receipts bucket is private');
select function_privs_are('public', 'treasury_fee_income', array[]::text[], 'anon', array[]::text[],
  'anon cannot execute treasury_fee_income');

-- A member's view of the uploaded receipt is still empty.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'treasury-receipts'), 0, 'a member still sees no receipts');

select * from finish();
rollback;
