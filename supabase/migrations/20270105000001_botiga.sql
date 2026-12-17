-- Botiga: the club's merch shop. Everything is made to order (no stock): a registered user
-- (member or not) fills a cart, pays online (Checkout, Edge Function shop-checkout) and picks the
-- order up at La Masia. Admins manage products and orders in Admin › Botiga.
--
--  * shop_products: the catalogue. Prices, texts, photos and variants are edited by admins.
--    `options` holds the variants, all optional:
--      { "models": [{ "name": "Home", "colors": ["navy", …] }],   -- e.g. Home / Dona
--        "colors": [{ "key": "navy", "name": "Gris marí", "hex": "#3A4452", "panel": "#1B1B1B" }],
--        "sizes":  ["XS", "S", "M", "L", "XL"] }
--    A model lists the colour keys it comes in (none listed = every colour). `photos` is a list of
--    { "path": "/botiga/x.jpg" | "<bucket path>", "color": "<key>" | null }; `specs` a list of
--    [label, value] rows. Visitors read active products; admins read and write all.
--  * shop_settings: one row with the pickup texts (place, hours, lead time; ca/es).
--  * shop_cart_items: each user's cart, one row per product + variant. Only the owner sees it.
--    The checkout function reads it with the service role and prices it from shop_products: the
--    app never sends a price.
--  * shop_orders + shop_order_lines: an order per checkout, with the lines frozen (name, variant,
--    unit price). Lifecycle: pending (Checkout open) → processing (delayed payment confirming) →
--    paid → ordered (admins ordered it from the supplier) → ready (at La Masia) → picked_up;
--    cancelled when the session expires or the payment fails. Only the Edge Functions (service
--    role) create and pay orders; admins move them forward with shop_set_status(). Rows survive
--    the buyer's account (user_id set null): Tresoreria needs them.
--  * treasury_shop_income(): paid orders as income (category «Botiga» in Tresoreria).

create table public.shop_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 2000),
  price_cents int not null check (price_cents between 0 and 100000),
  active boolean not null default true,
  sort int not null default 0,
  options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object'),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
  specs jsonb not null default '[]'::jsonb check (jsonb_typeof(specs) = 'array'),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shop_products enable row level security;
create policy "shop products: read active or admin" on public.shop_products
  for select to anon, authenticated using (active or public.is_admin());
create policy "shop products: admin insert" on public.shop_products
  for insert to authenticated with check (public.is_admin());
create policy "shop products: admin update" on public.shop_products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "shop products: admin delete" on public.shop_products
  for delete to authenticated using (public.is_admin());
revoke all on public.shop_products from public, anon, authenticated;
grant select on public.shop_products to anon, authenticated;
grant insert, update, delete on public.shop_products to authenticated;
grant select on public.shop_products to service_role;

create table public.shop_settings (
  id boolean primary key default true check (id),
  pickup_place text not null default 'La Masia de la Guineueta' check (length(pickup_place) <= 120),
  pickup_hours_ca text not null default 'Dimecres de 19 a 21 h' check (length(pickup_hours_ca) <= 200),
  pickup_hours_es text not null default 'Miércoles de 19 a 21 h' check (length(pickup_hours_es) <= 200),
  lead_time_ca text not null default 'unes 3–4 setmanes' check (length(lead_time_ca) <= 120),
  lead_time_es text not null default 'unas 3–4 semanas' check (length(lead_time_es) <= 120),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.shop_settings (id) values (true) on conflict (id) do nothing;

alter table public.shop_settings enable row level security;
create policy "shop settings: everyone reads" on public.shop_settings for select to anon, authenticated using (true);
create policy "shop settings: admin update" on public.shop_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.shop_settings from public, anon, authenticated;
grant select on public.shop_settings to anon, authenticated;
grant update (pickup_place, pickup_hours_ca, pickup_hours_es, lead_time_ca, lead_time_es, updated_by, updated_at)
  on public.shop_settings to authenticated;
grant select on public.shop_settings to service_role;

-- '' = no model / colour / size, so the variant can be part of the key.
create table public.shop_cart_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.shop_products (id) on delete cascade,
  model text not null default '' check (length(model) <= 40),
  color text not null default '' check (length(color) <= 40),
  size text not null default '' check (length(size) <= 20),
  quantity int not null check (quantity between 1 and 20),
  added_at timestamptz not null default now(),
  primary key (user_id, product_id, model, color, size)
);

alter table public.shop_cart_items enable row level security;
create policy "shop cart: own rows" on public.shop_cart_items
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.shop_cart_items from public, anon, authenticated;
grant select, insert, update, delete on public.shop_cart_items to authenticated;
grant select, insert, update, delete on public.shop_cart_items to service_role;

-- Adds to the signed-in user's cart (or adds to the quantity already there, at most 20).
create function public.shop_cart_add(p_product uuid, p_model text, p_color text, p_size text, p_quantity int)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 20 then
    raise exception 'invalid quantity';
  end if;
  insert into public.shop_cart_items (user_id, product_id, model, color, size, quantity)
  values (auth.uid(), p_product, coalesce(p_model, ''), coalesce(p_color, ''), coalesce(p_size, ''), p_quantity)
  on conflict (user_id, product_id, model, color, size)
  do update set quantity = least(20, public.shop_cart_items.quantity + excluded.quantity), added_at = now();
end;
$$;

revoke all on function public.shop_cart_add(uuid, text, text, text, int) from public, anon;
grant execute on function public.shop_cart_add(uuid, text, text, text, int) to authenticated;

create table public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  number int generated always as identity unique,
  user_id uuid references public.profiles (id) on delete set null,
  buyer_name text not null default '' check (length(buyer_name) <= 200),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'paid', 'ordered', 'ready', 'picked_up', 'cancelled')),
  total_cents int not null check (total_cents >= 0),
  stripe_session_id text unique check (stripe_session_id is null or length(stripe_session_id) <= 255),
  stripe_payment_intent text check (stripe_payment_intent is null or length(stripe_payment_intent) <= 255),
  paid_amount_cents int check (paid_amount_cents is null or paid_amount_cents >= 0),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  ordered_at timestamptz,
  ready_at timestamptz,
  picked_up_at timestamptz,
  cancelled_at timestamptz,
  -- Claimed by whoever sends each notice, so a retry never sends it twice.
  paid_notified_at timestamptz,
  ready_notified_at timestamptz,
  picked_up_notified_at timestamptz
);
create index shop_orders_user_idx on public.shop_orders (user_id, created_at desc);
create index shop_orders_status_idx on public.shop_orders (status);

create table public.shop_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.shop_orders (id) on delete cascade,
  product_id uuid references public.shop_products (id) on delete set null,
  product_name text not null check (length(product_name) between 1 and 80),
  model text not null default '',
  color text not null default '',
  color_name text not null default '',
  size text not null default '',
  photo text,
  quantity int not null check (quantity between 1 and 20),
  unit_price_cents int not null check (unit_price_cents >= 0)
);
create index shop_order_lines_order_idx on public.shop_order_lines (order_id);

alter table public.shop_orders enable row level security;
alter table public.shop_order_lines enable row level security;
create policy "shop orders: own or admin" on public.shop_orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "shop order lines: own or admin" on public.shop_order_lines
  for select to authenticated using (
    exists (select 1 from public.shop_orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
  );
revoke all on public.shop_orders, public.shop_order_lines from public, anon, authenticated;
grant select on public.shop_orders, public.shop_order_lines to authenticated;
grant select, insert, update, delete on public.shop_orders, public.shop_order_lines to service_role;

-- shop-checkout: a new order with its lines (priced by the function from shop_products).
-- p_lines: [{ product_id, product_name, model, color, color_name, size, photo, quantity, unit_price_cents }]
create function public.shop_open_order(p_user uuid, p_buyer_name text, p_lines jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_order uuid;
  v_total int;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'no lines';
  end if;
  select sum((l->>'quantity')::int * (l->>'unit_price_cents')::int) into v_total from jsonb_array_elements(p_lines) l;
  insert into public.shop_orders (user_id, buyer_name, total_cents)
  values (p_user, left(coalesce(p_buyer_name, ''), 200), v_total)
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

revoke all on function public.shop_open_order(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.shop_open_order(uuid, text, jsonb) to service_role;

-- The cart lines an order took: gone from the cart once it is paid (or its payment is on the way).
create function public.shop_clear_cart_for(p_order uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.shop_cart_items c
   using public.shop_orders o, public.shop_order_lines l
   where o.id = p_order and l.order_id = o.id and c.user_id = o.user_id
     and c.product_id = l.product_id and c.model = l.model and c.color = l.color and c.size = l.size;
$$;

revoke all on function public.shop_clear_cart_for(uuid) from public, anon, authenticated;

-- The webhook's record of a paid Checkout Session. Returns:
--   'recorded'   the order is now paid (and its lines leave the cart);
--   'duplicate'  this session's payment was already recorded (webhook retry): nothing changes;
--   'refund'     an impossible state: no such order, another session, a cancelled order or an
--                amount that is not the order's total. Nothing changes; the webhook refunds it.
create function public.record_shop_payment(
  p_order uuid,
  p_session_id text,
  p_payment_intent text,
  p_amount_cents int,
  p_paid_at timestamptz
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.shop_orders%rowtype;
begin
  if p_session_id is null or btrim(p_session_id) = '' then
    raise exception 'missing session id';
  end if;
  select * into o from public.shop_orders where id = p_order for update;
  if not found or o.stripe_session_id is distinct from p_session_id then
    return 'refund';
  end if;
  if o.status in ('paid', 'ordered', 'ready', 'picked_up') then
    return 'duplicate';
  end if;
  if o.status = 'cancelled' or p_amount_cents is distinct from o.total_cents then
    return 'refund';
  end if;
  update public.shop_orders
     set status = 'paid', paid_at = coalesce(p_paid_at, now()),
         stripe_payment_intent = nullif(btrim(coalesce(p_payment_intent, '')), ''), paid_amount_cents = p_amount_cents
   where id = p_order;
  perform public.shop_clear_cart_for(p_order);
  return 'recorded';
end;
$$;

revoke all on function public.record_shop_payment(uuid, text, text, int, timestamptz) from public, anon, authenticated;
grant execute on function public.record_shop_payment(uuid, text, text, int, timestamptz) to service_role;

-- shop-checkout and the webhook: the order's session, and what happens to an unpaid one.
--   'attach'      the Checkout Session created for a pending order;
--   'processing'  checkout completed with a delayed method: the lines leave the cart;
--   'release'     the session expired or the payment failed: the order is cancelled.
-- Returns 'ok' or 'ignored' (another session, or the order has moved on).
create function public.shop_session_event(p_order uuid, p_session_id text, p_event text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_rows int;
begin
  if p_event = 'attach' then
    update public.shop_orders set stripe_session_id = p_session_id
     where id = p_order and status = 'pending' and stripe_session_id is null;
  elsif p_event = 'processing' then
    update public.shop_orders set status = 'processing'
     where id = p_order and status = 'pending' and stripe_session_id = p_session_id;
    get diagnostics v_rows = row_count;
    if v_rows = 1 then
      perform public.shop_clear_cart_for(p_order);
    end if;
    return case when v_rows = 1 then 'ok' else 'ignored' end;
  elsif p_event = 'release' then
    update public.shop_orders set status = 'cancelled', cancelled_at = now()
     where id = p_order and status in ('pending', 'processing')
       and (stripe_session_id = p_session_id or (stripe_session_id is null and p_session_id is null));
  else
    raise exception 'invalid event';
  end if;
  get diagnostics v_rows = row_count;
  return case when v_rows = 1 then 'ok' else 'ignored' end;
end;
$$;

revoke all on function public.shop_session_event(uuid, text, text) from public, anon, authenticated;
grant execute on function public.shop_session_event(uuid, text, text) to service_role;

-- Admins move orders one step forward: paid → ordered → ready → picked_up. Only the given orders
-- that are exactly one step behind change (so «Marcar tot» never touches an order paid meanwhile).
-- Returns the ids that changed (the app then asks notify-shop to tell the buyers).
create function public.shop_set_status(p_ids uuid[], p_status text)
returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_from text;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_from := case p_status when 'ordered' then 'paid' when 'ready' then 'ordered' when 'picked_up' then 'ready' end;
  if v_from is null then
    raise exception 'invalid status';
  end if;
  return query
    update public.shop_orders
       set status = p_status,
           ordered_at = case when p_status = 'ordered' then now() else ordered_at end,
           ready_at = case when p_status = 'ready' then now() else ready_at end,
           picked_up_at = case when p_status = 'picked_up' then now() else picked_up_at end
     where id = any (p_ids) and status = v_from
    returning id;
end;
$$;

revoke all on function public.shop_set_status(uuid[], text) from public, anon;
grant execute on function public.shop_set_status(uuid[], text) to authenticated;

-- Tresoreria: every paid order is club income on the (Madrid) day it was paid.
create function public.treasury_shop_income()
returns table (paid_on date, order_id uuid, order_number int, buyer_name text, amount_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select (o.paid_at at time zone 'Europe/Madrid')::date, o.id, o.number,
           coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(o.buyer_name), ''), '')::text,
           coalesce(o.paid_amount_cents, o.total_cents)::bigint
      from public.shop_orders o
      left join public.profiles p on p.id = o.user_id
     where o.status in ('paid', 'ordered', 'ready', 'picked_up') and o.paid_at is not null
     order by o.paid_at, o.number;
end;
$$;

revoke execute on function public.treasury_shop_income() from public, anon;
grant execute on function public.treasury_shop_income() to authenticated;

-- Product photos uploaded by admins: public read, admin write.
insert into storage.buckets (id, name, public) values ('shop-photos', 'shop-photos', true)
  on conflict (id) do nothing;
create policy "shop photos: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'shop-photos' and public.is_admin());
create policy "shop photos: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'shop-photos' and public.is_admin());
create policy "shop photos: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'shop-photos' and public.is_admin());

-- The first catalogue. Prices are examples: admins change them in Admin › Botiga.
insert into public.shop_products (slug, name, description, price_cents, sort, options, photos, specs) values
(
  'polar', 'Polar CAM 9B',
  'Micropolar bicolor amb l''escut brodat al pit i «CAM 9B» a la màniga. Butxaca de pit amb cremallera.',
  3500, 10,
  '{"models":[{"name":"Home","colors":["forest","navy","black","red","sky"]},{"name":"Dona","colors":["navy","black","red"]}],
    "colors":[{"key":"forest","name":"Verd bosc","hex":"#2F4A35","panel":"#1B1B1B"},
              {"key":"navy","name":"Gris marí","hex":"#3A4452","panel":"#1B1B1B"},
              {"key":"black","name":"Negre","hex":"#1B1B1B","panel":"#1B1B1B"},
              {"key":"red","name":"Vermell","hex":"#C8262E","panel":"#1B1B1B"},
              {"key":"sky","name":"Blau cel","hex":"#7FB5DE","panel":"#1B1B1B"}],
    "sizes":["XS","S","M","L","XL"]}',
  '[{"path":"/productes/producte_polar_3.jpg","color":"navy"},{"path":"/productes/producte_polar.jpg","color":"navy"},
    {"path":"/productes/producte_polar_2.jpg","color":"navy"},{"path":"/productes/producte_polar_4.jpg","color":"navy"}]',
  '[["Base","Projob 2325 (home) · 2326 (dona)"],["Teixit","100 % polièster, micropolar"],
    ["Detalls","Panells negres, cremallera sencera, butxaques amb cremallera"],
    ["Brodat","Escut al pit i «CAM 9B» a la màniga, en vermell"]]'
),
(
  'samarreta-rocobloc', 'Samarreta Rocobloc',
  'Samarreta de cotó amb l''escut davant i «Rocobloc · open d''escalada urbana» a l''esquena.',
  1500, 20,
  '{"colors":[{"key":"red","name":"Vermell","hex":"#C8262E"},{"key":"white","name":"Blanc","hex":"#F7F7F4"},
              {"key":"black","name":"Negre","hex":"#1B1B1B"}],
    "sizes":["XS","S","M","L","XL"]}',
  '[{"path":"/productes/producte_camiseta_1.jpg","color":"red"},{"path":"/productes/producte_camiseta_2.jpg","color":"red"},
    {"path":"/productes/producte_camiseta_3.jpg","color":"white"},{"path":"/productes/producte_camiseta_4.jpg","color":"white"},
    {"path":"/productes/producte_camiseta_5.jpg","color":"black"},{"path":"/productes/producte_camiseta_6.jpg","color":"black"}]',
  '[["Teixit","Cotó"],["Davant","Escut CAM 9B"],["Esquena","Rocobloc · open d''escalada urbana"]]'
),
(
  'buf-rocobloc', 'Buf Rocobloc', 'Tub multifunció amb l''escut i el mapa topogràfic, vermell i negre.', 800, 30, '{}',
  '[{"path":"/productes/producte_buf.jpg","color":null},{"path":"/productes/producte_buf_1.jpg","color":null}]',
  '[["Mida","Única"],["Disseny","Escut CAM 9B · Rocobloc"]]'
),
(
  'bandera', 'Bandera CAM 9B',
  'Bandera vermella amb l''escut, amb ullets metàl·lics per penjar-la al refugi, a la paret de bloc o al balcó.', 2000, 40, '{}',
  '[{"path":"/productes/producte_bandera.jpg","color":null}]',
  '[["Mida","Una mida"],["Acabat","Ullets als quatre cantons"]]'
),
(
  'tassa', 'Tassa CAM 9B', 'Tassa de ceràmica amb l''escut del club.', 1000, 50,
  '{"colors":[{"key":"white","name":"Blanc","hex":"#F7F7F4"},{"key":"black","name":"Negre","hex":"#1B1B1B"}]}',
  '[{"path":"/productes/producte_taza_1.jpg","color":"white"},{"path":"/productes/producte_taza_2.jpg","color":"black"}]',
  '[["Material","Ceràmica"],["Disseny","Escut CAM 9B"]]'
),
(
  'mosqueto', 'Mosquetó CAM 9B', 'Mosquetó vermell i negre amb «CAM 9B» gravat.', 1200, 60, '{}',
  '[{"path":"/productes/producte_mosqueto.jpg","color":null}]',
  '[["Acabat","Vermell i negre, gravat «CAM 9B»"]]'
),
(
  'ronyonera', 'Ronyonera CAM 9B', 'Ronyonera negra amb l''escut brodat en vermell i cremalleres.', 1800, 70, '{}',
  '[{"path":"/productes/producte_rinyonera.jpg","color":null}]',
  '[["Color","Negre"],["Brodat","Escut CAM 9B en vermell"]]'
),
(
  'agenda-2027', 'Agenda 2027', 'Agenda 2027 de tapa negra amb l''escut, goma i punt de llibre vermells.', 1200, 80, '{}',
  '[{"path":"/productes/producte_agenda.jpg","color":null}]',
  '[["Any","2027"],["Detalls","Goma i cinta de punt de llibre"]]'
)
on conflict (slug) do nothing;
