-- Admin → Membres → Exporta: everyone's data in the columns the CSV import takes (so an export can
-- be imported again), plus when they signed up. Admins only, like admin_member_list.
create function public.admin_member_export()
returns table (
  id uuid,
  full_name text,
  email text,
  role public.app_role,
  phone text,
  language text,
  is_federated boolean,
  licence_number text,
  licence_expires_on date,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, p.role, p.phone, p.language, p.is_federated,
           p.licence_number, p.licence_expires_on, p.created_at
      from public.profiles p
      join auth.users u on u.id = p.id
     order by p.full_name, p.id;
end;
$$;

revoke all on function public.admin_member_export() from public, anon;
grant execute on function public.admin_member_export() to authenticated;
