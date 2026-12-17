begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

-- A paid shop order in the treasury carries its buyer's photo, as a fee does.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000008fa', 'adria.rebollo@gmail.com', '{"full_name":"Admin"}', now()),
  ('00000000-0000-0000-0000-0000000008f1', 'anna8@test.cat', '{"full_name":"Anna Sòcia"}', now());
update public.profiles set avatar_path = '00000000-0000-0000-0000-0000000008f1/a.jpg'
 where id = '00000000-0000-0000-0000-0000000008f1';
insert into public.shop_orders (user_id, buyer_name, status, total_cents, paid_at)
  values ('00000000-0000-0000-0000-0000000008f1', 'Anna Sòcia', 'paid', 1000, now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000008fa","role":"authenticated"}';
select is((select buyer_avatar_path from public.treasury_shop_income()), '00000000-0000-0000-0000-0000000008f1/a.jpg',
  'the shop income gives the buyer''s photo');
reset role;

select * from finish();
rollback;
