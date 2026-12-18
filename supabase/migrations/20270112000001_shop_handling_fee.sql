-- «Despeses de gestió» move from the membership fee to the Botiga.
--
-- The single handling fee (payment_settings.handling_fee_cents, set_handling_fee; its panel moves
-- from Tresoreria → Quotes to Admin › Botiga › Recollida) is no
-- longer added to online membership fee payments (fee-checkout passes 0); it is charged on Botiga
-- orders paid online, as its own Checkout line. So:
--  * shop_orders.handling_cents: the fee charged on the order (0 = none). total_cents includes it,
--    so record_shop_payment's amount check (paid = total) still holds.
--  * shop_open_order(p_user, p_buyer_name, p_lines, p_handling_cents): the 3-argument version is
--    replaced. p_handling_cents defaults to 0, so a caller still sending three arguments (the old
--    shop-checkout, until it is redeployed right after this migration) opens orders with no fee,
--    and its Checkout has no fee line either: the amounts keep matching.
--  * shop_handling_fee(): the fee for the cart (anyone: it is not secret). payment_settings stays
--    admin-only.

alter table public.shop_orders
  add column handling_cents int not null default 0 check (handling_cents >= 0);

drop function public.shop_open_order(uuid, text, jsonb);

create function public.shop_open_order(p_user uuid, p_buyer_name text, p_lines jsonb, p_handling_cents int default 0)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_order uuid;
  v_total int;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'no lines';
  end if;
  if p_handling_cents is null or p_handling_cents < 0 then
    raise exception 'invalid handling fee';
  end if;
  select sum((l->>'quantity')::int * (l->>'unit_price_cents')::int) into v_total from jsonb_array_elements(p_lines) l;
  insert into public.shop_orders (user_id, buyer_name, total_cents, handling_cents)
  values (p_user, left(coalesce(p_buyer_name, ''), 200), v_total + p_handling_cents, p_handling_cents)
  returning id into v_order;
  insert into public.shop_order_lines
    (order_id, product_id, product_name, model, color, color_name, size, photo, quantity, unit_price_cents)
  select v_order, (l->>'product_id')::uuid, l->>'product_name', coalesce(l->>'model', ''), coalesce(l->>'color', ''),
         coalesce(l->>'color_name', ''), coalesce(l->>'size', ''), l->>'photo', (l->>'quantity')::int,
         (l->>'unit_price_cents')::int
    from jsonb_array_elements(p_lines) l;
  return v_order;
end;
$$;

revoke all on function public.shop_open_order(uuid, text, jsonb, int) from public, anon, authenticated;
grant execute on function public.shop_open_order(uuid, text, jsonb, int) to service_role;

-- The handling fee the Botiga charges (cents, 0 = none): shown in the cart before paying.
create function public.shop_handling_fee() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select handling_fee_cents from public.payment_settings limit 1), 0);
$$;

revoke all on function public.shop_handling_fee() from public;
grant execute on function public.shop_handling_fee() to anon, authenticated, service_role;
