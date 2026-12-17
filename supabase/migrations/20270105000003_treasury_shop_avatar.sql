-- The treasury's shop income also gives the buyer's photo, so a sale shows it as a fee does.
drop function public.treasury_shop_income();

create function public.treasury_shop_income()
returns table (paid_on date, order_id uuid, order_number int, buyer_name text, buyer_avatar_path text, amount_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select (o.paid_at at time zone 'Europe/Madrid')::date, o.id, o.number,
           coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(o.buyer_name), ''), '')::text,
           p.avatar_path::text,
           coalesce(o.paid_amount_cents, o.total_cents)::bigint
      from public.shop_orders o
      left join public.profiles p on p.id = o.user_id
     where o.status in ('paid', 'ordered', 'ready', 'picked_up') and o.paid_at is not null
     order by o.paid_at, o.number;
end;
$$;
revoke execute on function public.treasury_shop_income() from public, anon;
grant execute on function public.treasury_shop_income() to authenticated;
