-- The treasury lists each member fee on its own line, with who paid it ("Quota soci 2026 · Anna"),
-- instead of one line per day. Still admin-only and read from membership_fees (fees are never
-- typed in as movements). Each line is that year's fee; null when the year has no amount yet.
drop function public.treasury_fee_income();

create function public.treasury_fee_income()
returns table (paid_on date, fee_year int, user_id uuid, member_name text, avatar_path text, amount_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select f.paid_on, f.year, f.user_id, coalesce(nullif(btrim(p.full_name), ''), u.email)::text, p.avatar_path,
           y.amount_cents::bigint
      from public.membership_fees f
      join public.profiles p on p.id = f.user_id
      left join auth.users u on u.id = f.user_id
      left join public.membership_fee_years y on y.year = f.year
     order by f.paid_on, f.year, p.full_name;
end;
$$;

revoke execute on function public.treasury_fee_income() from public, anon;
grant execute on function public.treasury_fee_income() to authenticated;
