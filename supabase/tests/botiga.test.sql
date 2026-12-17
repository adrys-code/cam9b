begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Fixtures (fake users): an admin (seeded email), a member and a plain registered user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000007fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000007f1', 'anna@test.cat', '{"full_name":"Anna Sòcia"}', now()),
  ('00000000-0000-0000-0000-0000000007f2', 'pep@test.cat', '{"full_name":"Pep No Soci"}', now());
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-0000000007f1';

-- The seeded catalogue.
-- Eight seeded here, eight more by 20270109000001_shop_categories.
select is((select count(*)::int from public.shop_products where active), 16, 'sixteen products are seeded');
select is((select price_cents from public.shop_products where slug = 'polar'), 3500, 'the polar costs 35 €');
select is(
  (select jsonb_array_length(options->'models'->1->'colors') from public.shop_products where slug = 'polar'), 3,
  'the women''s polar comes in three colours');
select is((select pickup_hours_ca from public.shop_settings), 'Dimecres de 19 a 21 h', 'default pickup hours');

-- Visitors browse the active catalogue and the pickup texts, nothing else.
update public.shop_products set active = false where slug = 'agenda-2027';
set local role anon;
select is((select count(*)::int from public.shop_products), 15, 'anon sees only active products');
select is((select pickup_place from public.shop_settings), 'La Masia de la Guineueta', 'anon reads the pickup place');
select throws_ok($$select * from public.shop_orders$$, '42501', null, 'anon cannot read orders');
select throws_ok($$select * from public.shop_cart_items$$, '42501', null, 'anon has no cart');
select throws_ok(
  $$select public.shop_cart_add((select id from public.shop_products where slug = 'polar'), 'Home', 'navy', 'M', 1)$$,
  '42501', null, 'anon cannot add to a cart');
reset role;

-- A registered user (not a member) fills their own cart.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000007f2","role":"authenticated"}';
select lives_ok(
  $$select public.shop_cart_add((select id from public.shop_products where slug = 'polar'), 'Home', 'navy', 'M', 1)$$,
  'a registered user adds a polar to their cart');
select lives_ok(
  $$select public.shop_cart_add((select id from public.shop_products where slug = 'buf-rocobloc'), '', '', '', 2)$$,
  'and two bufs');
select lives_ok(
  $$select public.shop_cart_add((select id from public.shop_products where slug = 'buf-rocobloc'), null, null, null, 1)$$,
  'adding the same variant again');
select is((select quantity from public.shop_cart_items where product_id = (select id from public.shop_products where slug = 'buf-rocobloc')), 3,
  'adds to the quantity already in the cart');
select throws_ok(
  $$select public.shop_cart_add((select id from public.shop_products where slug = 'bandera'), '', '', '', 21)$$,
  'P0001', 'invalid quantity', 'at most 20 at a time');
select throws_ok(
  $$insert into public.shop_cart_items (user_id, product_id, quantity) values ('00000000-0000-0000-0000-0000000007f1', (select id from public.shop_products where slug = 'bandera'), 1)$$,
  '42501', null, 'nobody writes someone else''s cart');
select is((select count(*)::int from public.shop_products where slug = 'agenda-2027'), 0, 'users do not see inactive products');
with u as (update public.shop_products set price_cents = 1 where slug = 'polar' returning id)
select is((select count(*)::int from u), 0, 'a user cannot change prices');
select throws_ok($$select public.shop_set_status(array[gen_random_uuid()], 'ordered')$$, '42501', null, 'a user cannot move orders');
select throws_ok($$select * from public.treasury_shop_income()$$, '42501', null, 'a user cannot read the shop income');
select throws_ok($$select public.record_shop_payment(gen_random_uuid(), 'cs_x', null, 100, now())$$, '42501', null, 'a user cannot pay an order');
select throws_ok($$select public.shop_open_order('00000000-0000-0000-0000-0000000007f2', 'x', '[]')$$, '42501', null, 'a user cannot open an order');
reset role;

-- The Edge Functions (service role): an order, its session, the payment.
set local role service_role;
create temporary table t_order on commit drop as
  select public.shop_open_order('00000000-0000-0000-0000-0000000007f2', 'Pep No Soci', jsonb_build_array(
    jsonb_build_object('product_id', (select id from public.shop_products where slug = 'polar'), 'product_name', 'Polar CAM 9B',
                       'model', 'Home', 'color', 'navy', 'color_name', 'Gris marí', 'size', 'M', 'quantity', 1, 'unit_price_cents', 3500),
    jsonb_build_object('product_id', (select id from public.shop_products where slug = 'buf-rocobloc'), 'product_name', 'Buf Rocobloc',
                       'quantity', 3, 'unit_price_cents', 800))) as id;
select is((select total_cents from public.shop_orders where id = (select id from t_order)), 5900, 'the order totals its lines');
select is((select status from public.shop_orders where id = (select id from t_order)), 'pending', 'a new order is pending');
select is(public.shop_session_event((select id from t_order), 'cs_one', 'attach'), 'ok', 'the session is attached');
select is(public.record_shop_payment((select id from t_order), 'cs_other', 'pi_1', 5900, now()), 'refund', 'another session''s payment is refunded');
select is(public.record_shop_payment((select id from t_order), 'cs_one', 'pi_1', 5000, now()), 'refund', 'a wrong amount is refunded');
select is(public.record_shop_payment((select id from t_order), 'cs_one', 'pi_1', 5900, '2027-01-10 10:42+01'), 'recorded', 'the payment is recorded');
select is(public.record_shop_payment((select id from t_order), 'cs_one', 'pi_1', 5900, now()), 'duplicate', 'a retry changes nothing');
select is((select count(*)::int from public.shop_cart_items where user_id = '00000000-0000-0000-0000-0000000007f2'), 0,
  'the paid lines leave the cart');
select is(public.record_shop_payment(gen_random_uuid(), 'cs_none', 'pi_2', 100, now()), 'refund', 'an unknown order is refunded');

-- An expired session cancels its order; its late payment would be refunded.
create temporary table t_order2 on commit drop as
  select public.shop_open_order('00000000-0000-0000-0000-0000000007f1', 'Anna Sòcia', jsonb_build_array(
    jsonb_build_object('product_id', (select id from public.shop_products where slug = 'bandera'), 'product_name', 'Bandera CAM 9B',
                       'quantity', 1, 'unit_price_cents', 2000))) as id;
grant select on t_order, t_order2 to authenticated;
select is(public.shop_session_event((select id from t_order2), 'cs_two', 'attach'), 'ok', 'second order attached');
select is(public.shop_session_event((select id from t_order2), 'cs_two', 'release'), 'ok', 'expired: the order is cancelled');
select is(public.record_shop_payment((select id from t_order2), 'cs_two', 'pi_3', 2000, now()), 'refund', 'a cancelled order is never paid');
reset role;

-- The buyer sees their own order; another user does not.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000007f1","role":"authenticated"}';
select is((select count(*)::int from public.shop_orders), 1, 'a user sees only their own orders');
select is((select count(*)::int from public.shop_order_lines), 1, 'and only their own lines');
reset role;

-- Admins move orders forward, one step at a time, and see the income.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000007fa","role":"authenticated"}';
select is((select count(*)::int from public.shop_set_status(array[(select id from t_order)], 'ready')), 0, 'a paid order cannot jump to ready');
select is((select count(*)::int from public.shop_set_status(array[(select id from t_order), (select id from t_order2)], 'ordered')), 1,
  'only paid orders become ordered');
select is((select count(*)::int from public.shop_set_status(array[(select id from t_order)], 'ready')), 1, 'ordered → ready');
select is((select status || '|' || (ready_at is not null)::text from public.shop_orders where id = (select id from t_order)), 'ready|true',
  'the step is stamped');
select is((select amount_cents || '|' || paid_on || '|' || buyer_name from public.treasury_shop_income()), '5900|2027-01-10|Pep No Soci',
  'paid orders are treasury income on the Madrid day they were paid');
with u as (update public.shop_products set price_cents = 3900 where slug = 'polar' returning id)
select is((select count(*)::int from u), 1, 'an admin changes a price');
reset role;

select * from finish();
rollback;
