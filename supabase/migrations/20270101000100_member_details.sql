-- The club's membership form («Fitxa d'inscripció per a membres del CAM 9Barris», 2027).
--
--  * member_details: one row per person with their personal data (first and last name, ID
--    document, birth date, postal address), the WhatsApp opt-in and when they consented to the
--    data processing. Personal data: only the person and the admins read it. Never in a view,
--    a public RPC or anything other members or anon can reach.
--  * member_licences: one row per person and year with their licence choice for that year: no
--    licence (federation and code null: club fee only) or a federation (FEEC/FEDME) and a code
--    (A–E). Prices live in the app (src/membership/licences.ts), never here.
--
-- NOM and COGNOMS are two separate columns and are never joined into one. profiles.full_name stays
-- the account's display name (shown in the app) and the form does not touch it. The phone stays in
-- profiles.phone (already own-or-admin), which the form updates.
-- Writes go through save_member_form (validated, one transaction); clients only read.

create table public.member_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  first_name text not null check (btrim(first_name) <> '' and length(first_name) <= 100),
  last_name text not null check (btrim(last_name) <> '' and length(last_name) <= 150),
  id_document text not null check (btrim(id_document) <> '' and length(id_document) <= 30),
  birth_date date not null check (birth_date >= date '1900-01-01'),
  address text not null check (btrim(address) <> '' and length(address) <= 300),
  whatsapp boolean not null,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.member_details enable row level security;
create policy "member details: read own or admin" on public.member_details
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.member_details from public, anon, authenticated;
grant select on public.member_details to authenticated;

create table public.member_licences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  federation text check (federation in ('feec', 'fedme')),
  code text check (code in ('A', 'B', 'C', 'D', 'E')),
  updated_at timestamptz not null default now(),
  primary key (user_id, year),
  check ((federation is null) = (code is null))
);

alter table public.member_licences enable row level security;
create policy "member licences: read own or admin" on public.member_licences
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.member_licences from public, anon, authenticated;
grant select on public.member_licences to authenticated;

-- Saves the form for p_user: the person themself or an admin (who may type in a paper form).
-- Same rules as the app (src/membership/memberForm.ts). Consent must be given; its first date
-- is kept. Errors: 'not allowed' (42501), 'member not found', 'invalid member form: <field>'.
create function public.save_member_form(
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
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'invalid member form: year'; end if;
  if (p_federation is null) <> (p_code is null)
     or (p_federation is not null and p_federation not in ('feec', 'fedme'))
     or (p_code is not null and p_code not in ('A', 'B', 'C', 'D', 'E')) then
    raise exception 'invalid member form: licence';
  end if;
  if p_whatsapp is null then raise exception 'invalid member form: whatsapp'; end if;
  if p_consent is distinct from true then raise exception 'invalid member form: consent'; end if;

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

  insert into public.member_licences (user_id, year, federation, code)
  values (p_user, p_year, p_federation, p_code)
  on conflict (user_id, year) do update
    set federation = excluded.federation, code = excluded.code, updated_at = now();

  update public.profiles set phone = v_phone where id = p_user;
end;
$$;

revoke all on function public.save_member_form(uuid, text, text, text, date, text, text, int, text, text, boolean, boolean)
  from public, anon;
grant execute on function public.save_member_form(uuid, text, text, text, date, text, text, int, text, text, boolean, boolean)
  to authenticated;

-- The admin export adds the form's fields and the licence chosen for p_year (the catalogue's
-- year in the app). New columns go after the old ones. Admins only, as before.
drop function public.admin_member_export();

create function public.admin_member_export(p_year int)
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
  created_at timestamptz,
  first_name text,
  last_name text,
  id_document text,
  birth_date date,
  address text,
  whatsapp boolean,
  consent_at timestamptz,
  licence_year int,
  licence_federation text,
  licence_code text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, p.role, p.phone, p.language, p.is_federated,
           p.licence_number, p.licence_expires_on, p.created_at,
           d.first_name, d.last_name, d.id_document, d.birth_date, d.address, d.whatsapp, d.consent_at,
           l.year, l.federation, l.code
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.member_details d on d.user_id = p.id
      left join public.member_licences l on l.user_id = p.id and l.year = p_year
     order by p.full_name, p.id;
end;
$$;

revoke all on function public.admin_member_export(int) from public, anon;
grant execute on function public.admin_member_export(int) to authenticated;
