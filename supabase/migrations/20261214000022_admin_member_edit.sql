-- Admins open one member's page (/admin/members/<id>) and edit their profile: every field the
-- member edits themselves, plus the role and the photo. Writes go through security definer RPCs
-- (the profiles UPDATE policy stays "own row only"); the photo lives in avatars/<userId>/.

-- One member (any role, also plain users) with their contact email and the fee for one year.
create function public.admin_get_member(p_user uuid, p_year int)
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  avatar_path text,
  language text,
  is_federated boolean,
  licence_number text,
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
    select p.id, p.full_name, u.email::text, p.phone, p.avatar_path, p.language, p.is_federated,
           p.licence_number, p.licence_expires_on, p.role, f.paid_on, f.note
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.membership_fees f on f.user_id = p.id and f.year = p_year
     where p.id = p_user;
end;
$$;

-- Update a member's profile and role. Same rules as the member's own form (name required, phone
-- format, licence data only when federated, expiry required then); the last admin keeps the role.
create function public.admin_update_profile(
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
end;
$$;

-- Point a member's profile at a photo in their own avatars folder (no path clears it).
create function public.admin_set_avatar(p_user uuid, p_path text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_path is not null and (p_path not like p_user::text || '/%' or p_path like '%..%') then
    raise exception 'invalid profile: avatar path';
  end if;
  update public.profiles set avatar_path = p_path where id = p_user;
  if not found then
    raise exception 'member not found';
  end if;
end;
$$;

revoke execute on function public.admin_get_member(uuid, int),
  public.admin_update_profile(uuid, text, text, boolean, public.app_role, text, text, date),
  public.admin_set_avatar(uuid, text) from public, anon;
grant execute on function public.admin_get_member(uuid, int),
  public.admin_update_profile(uuid, text, text, boolean, public.app_role, text, text, date),
  public.admin_set_avatar(uuid, text) to authenticated;

-- Admins manage every member's photo (avatars/<userId>/...). Select is needed for upserts.
create policy "avatars: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and public.is_admin());
create policy "avatars: admin write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_admin());
create policy "avatars: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and public.is_admin());
create policy "avatars: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and public.is_admin());
