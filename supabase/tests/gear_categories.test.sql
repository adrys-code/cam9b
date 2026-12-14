begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select enum_has_labels('public', 'gear_category',
  array['rope', 'hardware', 'protection', 'climbing', 'hiking', 'snow', 'camping', 'tshirts', 'bolting', 'other'],
  'gear_category has the club categories (and keeps the old ones), in display order');

insert into public.gear_items (id, name, category, total_qty) values
  ('00000000-0000-0000-0000-0000000000d1', 'Samarreta M', 'tshirts', 5),
  ('00000000-0000-0000-0000-0000000000d2', 'Corda vella', 'rope', 1);

select is((select category::text from public.gear_items where id = '00000000-0000-0000-0000-0000000000d1'), 'tshirts',
  'an item can use a new category');
select is((select category::text from public.gear_items where id = '00000000-0000-0000-0000-0000000000d2'), 'rope',
  'an old category is still valid');

select * from finish();
rollback;
