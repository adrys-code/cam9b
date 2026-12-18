begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- The handling fee («Despeses de gestió») is charged on Botiga orders paid online: it is part of
-- the order's total (what the payment must match) and stored on the order. Anyone sees how much it is.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000009fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000009f1', 'pep9@test.cat', '{"full_name":"Pep No Soci"}', now());
update public.payment_settings set handling_fee_cents = 500;

-- Visitors and users read the fee (the cart shows it), not the settings.
set local role anon;
select is(public.shop_handling_fee(), 500, 'anon reads the handling fee');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000009f1","role":"authenticated"}';
select is(public.shop_handling_fee(), 500, 'a user reads the handling fee');
select throws_ok(
  $$select public.shop_open_order('00000000-0000-0000-0000-0000000009f1', 'x', '[]', 0)$$,
  '42501', null, 'a user cannot open an order');
reset role;

-- The Edge Function (service role) opens the order with the fee.
set local role service_role;
create temporary table t_order on commit drop as
  select public.shop_open_order('00000000-0000-0000-0000-0000000009f1', 'Pep No Soci', jsonb_build_array(
    jsonb_build_object('product_id', (select id from public.shop_products where slug = 'buf-rocobloc'), 'product_name', 'Buf Rocobloc',
                       'quantity', 2, 'unit_price_cents', 800)), 500) as id;
select is((select total_cents from public.shop_orders where id = (select id from t_order)), 2100, 'the total is the lines plus the handling fee');
select is((select handling_cents from public.shop_orders where id = (select id from t_order)), 500, 'the order keeps its handling fee');
select throws_ok(
  $$select public.shop_open_order('00000000-0000-0000-0000-0000000009f1', 'x',
      '[{"product_name":"Buf","quantity":1,"unit_price_cents":800}]', -1)$$,
  'P0001', 'invalid handling fee', 'the handling fee cannot be negative');

select is(public.shop_session_event((select id from t_order), 'cs_h1', 'attach'), 'ok', 'the session is attached');
select is(public.record_shop_payment((select id from t_order), 'cs_h1', 'pi_h1', 1600, now()), 'refund',
  'a payment without the handling fee is refunded');
select is(public.record_shop_payment((select id from t_order), 'cs_h1', 'pi_h1', 2100, now()), 'recorded',
  'a payment of lines plus handling fee is recorded');
select is((select paid_amount_cents from public.shop_orders where id = (select id from t_order)), 2100, 'the paid amount includes the fee');

-- Without the fee (or an older caller with three arguments): no handling.
create temporary table t_order2 on commit drop as
  select public.shop_open_order('00000000-0000-0000-0000-0000000009f1', 'Pep No Soci', jsonb_build_array(
    jsonb_build_object('product_name', 'Buf Rocobloc', 'quantity', 1, 'unit_price_cents', 800))) as id;
select is((select total_cents || '|' || handling_cents from public.shop_orders where id = (select id from t_order2)), '800|0',
  'an order opened without a fee has none');
reset role;

-- Nothing else is exposed: anon still cannot read the payment settings.
set local role anon;
select throws_ok($$select handling_fee_cents from public.payment_settings$$, '42501', null, 'anon still cannot read payment settings');
reset role;

select * from finish();
rollback;
