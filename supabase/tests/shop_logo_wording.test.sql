begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

-- The club's mark is called «logo» in the shop, never «escut».
select is(
  (select count(*)::int from public.shop_products
    where name ilike '%escut%' or description ilike '%escut%' or specs::text ilike '%escut%'),
  0, 'no product text says «escut»');
select is(
  (select description from public.shop_products where slug = 'tassa'),
  'Tassa de ceràmica amb el logo del club.', 'the mug says «el logo»');

select * from finish();
rollback;
