-- The club's mark is its «logo», not its «escut»: reword the seeded product texts.
update public.shop_products
   set description = replace(replace(description, 'l''escut', 'el logo'), 'Escut', 'Logo'),
       specs = replace(replace(specs::text, 'l''escut', 'el logo'), 'Escut', 'Logo')::jsonb,
       name = replace(name, 'Escut', 'Logo')
 where name ilike '%escut%' or description ilike '%escut%' or specs::text ilike '%escut%';
