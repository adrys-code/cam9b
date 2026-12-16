-- /admin/members manages every account: Usuaris, Socis and Admins.
-- * admin_member_list returns all roles now (the page splits them in tabs); the fee columns are
--   still those of members and admins only (a plain user has no fee).
-- * admin_set_role: the list's quick actions (Fes soci, Fes admin, Treu admin, Treu de soci).
--   Never leaves the club without an admin. Making someone a member settles their pending
--   membership request as approved, so it no longer waits in /admin/requests.

create or replace function public.admin_member_list(p_year int)
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  avatar_path text,
  is_federated boolean,
  licence_expires_on date,
  role public.app_role,
  fee_paid_on date,
  fee_note text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, p.phone, p.avatar_path, p.is_federated,
           p.licence_expires_on, p.role,
           case when p.role <> 'user' then f.paid_on end,
           case when p.role <> 'user' then f.note end
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.membership_fees f on f.user_id = p.id and f.year = p_year
     order by p.full_name, p.id;
end;
$$;

create function public.admin_set_role(p_user uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old public.app_role;
begin
  perform public.assert_admin();
  v_old := public.current_role_of(p_user);
  if v_old is null then raise exception 'member not found'; end if;
  if p_role is null then raise exception 'invalid profile: role'; end if;
  if v_old = p_role then return; end if;
  if p_role <> 'admin' then
    perform public.assert_not_last_admin(p_user);
  end if;
  update public.profiles set role = p_role where id = p_user;
  if p_role <> 'user' then
    update public.membership_requests
       set status = 'approved', decided_by = auth.uid(), decided_at = now()
     where user_id = p_user and status = 'pending';
  end if;
end;
$$;
revoke execute on function public.admin_set_role(uuid, public.app_role) from public, anon;
grant execute on function public.admin_set_role(uuid, public.app_role) to authenticated;
