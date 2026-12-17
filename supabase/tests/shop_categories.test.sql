begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Fixtures (fake users): an admin (seeded email) and a plain registered user.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000008fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000008f2', 'pep@test.cat', '{"full_name":"Pep No Soci"}', now())
on conflict (id) do nothing;

-- The table.
select has_table('public', 'shop_categories', 'shop_categories exists');
select col_is_unique('public', 'shop_categories', 'slug', 'a category slug is unique');
select col_is_null('public', 'shop_products', 'category_id', 'a product may have no category');

-- The seed: four categories in order, with their Spanish names.
select results_eq(
  $$select slug, name, coalesce(name_es, name) from public.shop_categories order by sort$$,
  $$values ('roba', 'Roba', 'Ropa'), ('muntanya', 'Muntanya i escalada', 'Montaña y escalada'),
           ('accessoris', 'Accessoris', 'Accesorios'), ('casa', 'Per a casa', 'Para casa')$$,
  'four categories are seeded in order');

-- Every seeded product has its category.
select results_eq(
  $$select p.slug, c.slug from public.shop_products p join public.shop_categories c on c.id = p.category_id
     where p.slug in ('polar', 'samarreta-rocobloc', 'mosqueto', 'ronyonera', 'buf-rocobloc', 'tassa', 'bandera', 'agenda-2027')
     order by p.slug$$,
  $$values ('agenda-2027', 'casa'), ('bandera', 'casa'), ('buf-rocobloc', 'accessoris'), ('mosqueto', 'muntanya'),
           ('polar', 'roba'), ('ronyonera', 'muntanya'), ('samarreta-rocobloc', 'roba'), ('tassa', 'casa')$$,
  'the eight products on sale have their category');

-- The eight new products are seeded on sale, at example prices, with their photo and category.
select results_eq(
  $$select p.slug, c.slug, p.price_cents, p.active, p.photos->0->>'path' from public.shop_products p
      join public.shop_categories c on c.id = p.category_id
     where p.slug in ('dessuadora', 'gorro', 'magnesera', 'cantimplora', 'clauer', 'pegats', 'adhesius', 'portallapis')
     order by p.sort$$,
  $$values ('dessuadora', 'roba', 3000, true, '/productes/producte_dessuadora.jpg'),
           ('gorro', 'roba', 1500, true, '/productes/producte_gorro.jpg'),
           ('magnesera', 'muntanya', 1800, true, '/productes/producte_magnesera.jpg'),
           ('cantimplora', 'muntanya', 2000, true, '/productes/producte_cantimplora.jpg'),
           ('clauer', 'accessoris', 600, true, '/productes/producte_clauer.jpg'),
           ('pegats', 'accessoris', 800, true, '/productes/producte_pegats.jpg'),
           ('adhesius', 'accessoris', 400, true, '/productes/producte_adhesius.jpg'),
           ('portallapis', 'casa', 900, true, '/productes/producte_portallapis.jpg')$$,
  'eight new products are seeded on sale');
select is((select count(*)::int from public.shop_products where slug in ('dessuadora', 'gorro', 'portallapis') and options = '{}'::jsonb), 3,
  'the new products have no options yet');
select is((select count(*)::int from public.shop_products where active), 16, 'sixteen products on sale');
-- «Tot» lists them grouped by category, as in the approved design.
select is(
  (select array_agg(slug order by sort) from public.shop_products),
  array['polar', 'dessuadora', 'samarreta-rocobloc', 'gorro', 'magnesera', 'cantimplora', 'mosqueto', 'ronyonera',
        'buf-rocobloc', 'clauer', 'pegats', 'adhesius', 'tassa', 'bandera', 'agenda-2027', 'portallapis'],
  'the catalogue is ordered by category');

-- Visitors and users read the categories; only admins write them.
set local role anon;
select is((select count(*)::int from public.shop_categories), 4, 'anon reads the categories');
select throws_ok($$insert into public.shop_categories (slug, name) values ('x', 'X')$$, '42501', null, 'anon cannot add a category');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000008f2","role":"authenticated"}';
select is((select count(*)::int from public.shop_categories), 4, 'a user reads the categories');
select throws_ok($$insert into public.shop_categories (slug, name) values ('x', 'X')$$, '42501', null, 'a user cannot add a category');
update public.shop_categories set name = 'Pirata' where slug = 'roba';
delete from public.shop_categories where slug = 'casa';
reset role;
select is((select name from public.shop_categories where slug = 'roba'), 'Roba', 'a user cannot rename a category');
select is((select count(*)::int from public.shop_categories), 4, 'a user cannot delete a category');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000008fa","role":"authenticated"}';
select lives_ok($$insert into public.shop_categories (slug, name, sort) values ('llibres', 'Llibres', 50)$$, 'an admin adds a category');
select lives_ok($$update public.shop_categories set name = 'Roba i barrets', name_es = 'Ropa y gorros' where slug = 'roba'$$, 'an admin renames one');
select is((select name_es from public.shop_categories where slug = 'roba'), 'Ropa y gorros', 'the rename is saved');
select lives_ok(
  $$update public.shop_products set category_id = (select id from public.shop_categories where slug = 'llibres') where slug = 'agenda-2027'$$,
  'an admin moves a product to another category');
select throws_ok($$insert into public.shop_categories (slug, name) values ('roba', 'Roba 2')$$, '23505', null, 'slugs are unique');
select throws_ok($$insert into public.shop_categories (slug, name) values ('Mal Slug', 'X')$$, '23514', null, 'slugs are lowercase-dashed');
select throws_ok($$insert into public.shop_categories (slug, name) values ('buit', '  ')$$, '23514', null, 'a category needs a name');

-- Deleting a category only un-assigns its products.
select lives_ok($$delete from public.shop_categories where slug = 'casa'$$, 'an admin deletes a category');
reset role;
select is((select count(*)::int from public.shop_products where slug in ('tassa', 'bandera', 'portallapis') and category_id is null), 3,
  'its products stay, with no category');
select is((select count(*)::int from public.shop_products where slug = 'polar' and category_id is not null), 1,
  'other products keep theirs');

select * from finish();
rollback;
