-- Botiga categories: the catalogue's chips («Tot», «Roba 4», …) filter by them (/botiga?cat=<slug>).
--
--  * shop_categories: id, slug (the URL's ?cat=, unique), name (ca) and name_es (falls back to
--    name), sort. Everyone reads them; admins write them (Admin › Botiga › Productes). A category
--    with no product on sale is not shown in the shop.
--  * shop_products.category_id: optional. Deleting a category only un-assigns its products; a
--    product with no category shows under «Tot» only.
--
-- Also seeds the four first categories, assigns the eight products on sale and adds eight new
-- products, on sale at example prices with no options yet: admins change prices, options and
-- visibility in Admin › Botiga.

create table public.shop_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  name text not null check (length(btrim(name)) between 1 and 60),
  name_es text check (name_es is null or length(name_es) <= 60),
  sort int not null default 0,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shop_categories enable row level security;
create policy "shop categories: everyone reads" on public.shop_categories
  for select to anon, authenticated using (true);
create policy "shop categories: admin insert" on public.shop_categories
  for insert to authenticated with check (public.is_admin());
create policy "shop categories: admin update" on public.shop_categories
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "shop categories: admin delete" on public.shop_categories
  for delete to authenticated using (public.is_admin());
revoke all on public.shop_categories from public, anon, authenticated;
grant select on public.shop_categories to anon, authenticated;
grant insert, update, delete on public.shop_categories to authenticated;
grant select on public.shop_categories to service_role;

alter table public.shop_products
  add column category_id uuid references public.shop_categories (id) on delete set null;
create index shop_products_category_idx on public.shop_products (category_id);

insert into public.shop_categories (slug, name, name_es, sort) values
  ('roba', 'Roba', 'Ropa', 10),
  ('muntanya', 'Muntanya i escalada', 'Montaña y escalada', 20),
  ('accessoris', 'Accessoris', 'Accesorios', 30),
  ('casa', 'Per a casa', 'Para casa', 40)
on conflict (slug) do nothing;

update public.shop_products p
   set category_id = c.id
  from public.shop_categories c
 where p.category_id is null
   and (p.slug, c.slug) in (
     ('polar', 'roba'), ('samarreta-rocobloc', 'roba'),
     ('mosqueto', 'muntanya'), ('ronyonera', 'muntanya'),
     ('buf-rocobloc', 'accessoris'),
     ('tassa', 'casa'), ('bandera', 'casa'), ('agenda-2027', 'casa'));

-- The catalogue grouped by category («Tot» as in the approved design), leaving any sort an admin
-- has already changed alone.
update public.shop_products p
   set sort = v.new_sort
  from (values ('samarreta-rocobloc', 20, 30), ('mosqueto', 60, 70), ('ronyonera', 70, 80), ('buf-rocobloc', 30, 90),
               ('tassa', 50, 130), ('bandera', 40, 140), ('agenda-2027', 80, 150)) as v (slug, seed_sort, new_sort)
 where p.slug = v.slug and p.sort = v.seed_sort;

-- New products, on sale at example prices; admins add sizes and colours in Admin › Botiga.
insert into public.shop_products (slug, name, description, price_cents, active, sort, options, photos, specs, category_id)
select v.slug, v.name, v.description, v.price_cents, true, v.sort, '{}'::jsonb,
       jsonb_build_array(jsonb_build_object('path', '/productes/producte_' || v.slug || '.jpg', 'color', null)),
       '[]'::jsonb, c.id
  from (values
    ('dessuadora', 'Dessuadora CAM 9B', 'Dessuadora negra amb caputxa i el logo CAM 9B en vermell.', 3000, 20, 'roba'),
    ('gorro', 'Gorro CAM 9B', 'Gorro negre de punt amb el logo CAM 9B brodat en vermell.', 1500, 40, 'roba'),
    ('magnesera', 'Magnesera CAM 9B', 'Bossa de magnesi negra amb el logo CAM 9B en vermell, cinturó i portaraspall.', 1800, 50, 'muntanya'),
    ('cantimplora', 'Cantimplora CAM 9B', 'Ampolla negra amb nansa i el logo CAM 9B en vermell.', 2000, 60, 'muntanya'),
    ('clauer', 'Clauer CAM 9B', 'Clauer de cinta negra amb «CAM 9B» brodat en vermell i mosquetó.', 600, 100, 'accessoris'),
    ('pegats', 'Pegats CAM 9B', 'Pegats brodats amb el logo CAM 9B i el de Rocobloc, per cosir a la motxilla o la jaqueta.', 800, 110, 'accessoris'),
    ('adhesius', 'Adhesius CAM 9B', 'Adhesius amb el logo CAM 9B i el de Rocobloc, de diverses mides.', 400, 120, 'accessoris'),
    ('portallapis', 'Portallapis CAM 9B', 'Portallapis de ceràmica negra amb el logo CAM 9B en vermell.', 900, 160, 'casa')
  ) as v (slug, name, description, price_cents, sort, category)
  join public.shop_categories c on c.slug = v.category
on conflict (slug) do nothing;
