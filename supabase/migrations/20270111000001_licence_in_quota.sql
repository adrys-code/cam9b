-- The year's licence moves from the Fitxa to the profile's Quota tab and locks once that year's
-- fee is paid: changing it afterwards goes through the junta (admins).
--   save_member_licence: the Quota tab's choice (self or admin; 'licence locked' once paid).
--   save_member_form: p_year null saves only the personal data (the Fitxa); with a year it still
--   writes the licence (the membership request, the admin), but a member cannot change a paid one.

-- Raises 'licence locked' when p_user's fee for p_year is paid, the caller is not an admin and
-- the choice differs from the stored one.
create function public.check_licence_unlocked(p_user uuid, p_year int, p_federation text, p_code text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then return; end if;
  if not exists (select 1 from public.membership_fees f where f.user_id = p_user and f.year = p_year) then return; end if;
  if exists (
    select 1 from public.member_licences l
     where l.user_id = p_user and l.year = p_year
       and l.federation is not distinct from p_federation and l.code is not distinct from p_code
  ) then return; end if;
  raise exception 'licence locked';
end;
$$;
revoke all on function public.check_licence_unlocked(uuid, int, text, text) from public, anon, authenticated;

create function public.save_member_licence(p_user uuid, p_year int, p_federation text, p_code text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or (p_user is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.current_role_of(p_user) is null then
    raise exception 'member not found';
  end if;
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'invalid member form: year'; end if;
  if (p_federation is null) <> (p_code is null)
     or (p_federation is not null and p_federation not in ('feec', 'fedme'))
     or (p_code is not null and p_code not in ('A', 'B', 'C', 'D', 'E')) then
    raise exception 'invalid member form: licence';
  end if;
  perform public.check_licence_unlocked(p_user, p_year, p_federation, p_code);

  insert into public.member_licences (user_id, year, federation, code)
  values (p_user, p_year, p_federation, p_code)
  on conflict (user_id, year) do update
    set federation = excluded.federation, code = excluded.code, updated_at = now();
end;
$$;
revoke all on function public.save_member_licence(uuid, int, text, text) from public, anon;
grant execute on function public.save_member_licence(uuid, int, text, text) to authenticated;

create or replace function public.save_member_form(
  p_user uuid,
  p_first_name text,
  p_last_name text,
  p_id_document text,
  p_birth_date date,
  p_phone text,
  p_address text,
  p_year int,
  p_federation text,
  p_code text,
  p_whatsapp boolean,
  p_consent boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_first text := btrim(coalesce(p_first_name, ''));
  v_last text := btrim(coalesce(p_last_name, ''));
  v_doc text := upper(btrim(coalesce(p_id_document, '')));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_address text := btrim(coalesce(p_address, ''));
begin
  if auth.uid() is null or (p_user is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.current_role_of(p_user) is null then
    raise exception 'member not found';
  end if;
  if v_first = '' or length(v_first) > 100 then raise exception 'invalid member form: first name'; end if;
  if v_last = '' or length(v_last) > 150 then raise exception 'invalid member form: last name'; end if;
  if v_doc = '' or length(v_doc) > 30 then raise exception 'invalid member form: id document'; end if;
  if p_birth_date is null or p_birth_date < date '1900-01-01' or p_birth_date > current_date then
    raise exception 'invalid member form: birth date';
  end if;
  if v_phone !~ '^\+?[0-9 ]{9,15}$' then raise exception 'invalid member form: phone'; end if;
  if v_address = '' or length(v_address) > 300 then raise exception 'invalid member form: address'; end if;
  if p_year is not null and p_year not between 2000 and 2100 then raise exception 'invalid member form: year'; end if;
  if p_year is not null and (
       (p_federation is null) <> (p_code is null)
       or (p_federation is not null and p_federation not in ('feec', 'fedme'))
       or (p_code is not null and p_code not in ('A', 'B', 'C', 'D', 'E'))) then
    raise exception 'invalid member form: licence';
  end if;
  if p_whatsapp is null then raise exception 'invalid member form: whatsapp'; end if;
  if p_consent is distinct from true then raise exception 'invalid member form: consent'; end if;
  if p_year is not null then
    perform public.check_licence_unlocked(p_user, p_year, p_federation, p_code);
  end if;

  insert into public.member_details as d (user_id, first_name, last_name, id_document, birth_date, address, whatsapp)
  values (p_user, v_first, v_last, v_doc, p_birth_date, v_address, p_whatsapp)
  on conflict (user_id) do update
    set first_name = excluded.first_name,
        last_name = excluded.last_name,
        id_document = excluded.id_document,
        birth_date = excluded.birth_date,
        address = excluded.address,
        whatsapp = excluded.whatsapp,
        updated_at = now();

  if p_year is not null then
    insert into public.member_licences (user_id, year, federation, code)
    values (p_user, p_year, p_federation, p_code)
    on conflict (user_id, year) do update
      set federation = excluded.federation, code = excluded.code, updated_at = now();
  end if;

  update public.profiles set phone = v_phone where id = p_user;
end;
$$;
