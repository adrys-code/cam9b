-- One-step join ("Vull ser soci" for visitors): the sign-up carries the membership request in
-- its user metadata, `join: {phone, is_federated, motivation}`, and the database creates the
-- request once the email is confirmed (or at sign-up when it arrives already confirmed), so it
-- works without a session. Unconfirmed addresses (typos, spam) never reach the admins.
-- notified_at: the admin email is sent by notify-membership, which claims this column atomically,
-- so the client can safely ask for it more than once.

alter table public.membership_requests add column notified_at timestamptz;
-- Existing requests were announced by the client when they were sent.
update public.membership_requests set notified_at = created_at;

-- Clients insert only the request fields: setting notified_at would silence the admin email.
revoke insert on public.membership_requests from authenticated;
grant insert (user_id, full_name, phone, is_federated, motivation) on public.membership_requests to authenticated;

-- Creates the pending request from `join` metadata. Validates like the app (phone, required
-- name, motivation cut to 1000) and ignores anything malformed: it must never fail a sign-up.
create function public.create_join_request(uid uuid, meta jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := meta -> 'join';
  name text;
  phone text;
begin
  if j is null or jsonb_typeof(j) <> 'object' then return; end if;
  if jsonb_typeof(j -> 'phone') is distinct from 'string' then return; end if;
  phone := btrim(j ->> 'phone');
  if phone !~ '^\+?[0-9 ]{9,15}$' then return; end if;
  select nullif(btrim(p.full_name), '') into name from public.profiles p where p.id = uid;
  if name is null then return; end if;
  begin
    insert into public.membership_requests (user_id, full_name, phone, is_federated, motivation)
    values (
      uid,
      left(name, 200),
      phone,
      coalesce(case when jsonb_typeof(j -> 'is_federated') = 'boolean' then (j ->> 'is_federated')::boolean end, false),
      case when jsonb_typeof(j -> 'motivation') = 'string' then left(btrim(j ->> 'motivation'), 1000) else '' end
    )
    on conflict (user_id) where status = 'pending' do nothing;
  exception when others then
    null;
  end;
end;
$$;
revoke all on function public.create_join_request(uuid, jsonb) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  lang text := meta ->> 'language';
begin
  insert into public.profiles (id, full_name, language, role)
  values (
    new.id,
    coalesce(nullif(meta ->> 'full_name', ''), nullif(meta ->> 'name', ''), ''),
    case when lang in ('ca', 'es') then lang else 'ca' end,
    case when lower(new.email) = 'adria.rebollo@gmail.com' and new.email_confirmed_at is not null
      then 'admin'::public.app_role else 'user'::public.app_role end
  );
  if new.email_confirmed_at is not null then
    perform public.create_join_request(new.id, meta);
  end if;
  return new;
end;
$$;

create or replace function public.handle_user_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    if lower(new.email) = 'adria.rebollo@gmail.com' then
      update public.profiles set role = 'admin' where id = new.id;
    end if;
    perform public.create_join_request(new.id, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  end if;
  return new;
end;
$$;
