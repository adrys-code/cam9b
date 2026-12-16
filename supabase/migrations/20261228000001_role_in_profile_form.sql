-- Roles change in one place, the member page's role selector (admin_update_profile). Making
-- someone a soci there also approves their pending request to join, as admin_set_role does.
create or replace function public.admin_update_profile(
  p_user uuid,
  p_full_name text,
  p_language text,
  p_is_federated boolean,
  p_role public.app_role,
  p_phone text default null,
  p_licence_number text default null,
  p_licence_expires_on date default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p_full_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_licence text := nullif(btrim(coalesce(p_licence_number, '')), '');
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.current_role_of(p_user) is null then
    raise exception 'member not found';
  end if;
  if v_name = '' then
    raise exception 'invalid profile: name';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ]{9,15}$' then
    raise exception 'invalid profile: phone';
  end if;
  if p_language is null or p_language not in ('ca', 'es') then
    raise exception 'invalid profile: language';
  end if;
  if p_role is null then
    raise exception 'invalid profile: role';
  end if;
  if coalesce(p_is_federated, false) and p_licence_expires_on is null then
    raise exception 'invalid profile: licence date';
  end if;
  if p_role <> 'admin' then
    perform public.assert_not_last_admin(p_user);
  end if;

  update public.profiles
     set full_name = v_name,
         phone = v_phone,
         language = p_language,
         is_federated = coalesce(p_is_federated, false),
         licence_number = case when p_is_federated then v_licence end,
         licence_expires_on = case when p_is_federated then p_licence_expires_on end,
         role = p_role
   where id = p_user;
  if p_role <> 'user' then
    update public.membership_requests
       set status = 'approved', decided_by = auth.uid(), decided_at = now()
     where user_id = p_user and status = 'pending';
  end if;
end;
$$;
