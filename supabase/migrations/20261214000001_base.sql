-- cam9b base schema: profiles, roles, membership requests.

create type public.app_role as enum ('user', 'member', 'admin');
create type public.request_status as enum ('pending', 'approved', 'rejected');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_path text,
  language text not null default 'ca' check (language in ('ca', 'es')),
  is_federated boolean not null default false,
  licence_number text,
  licence_expires_on date,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Role helpers. security definer so they can read profiles regardless of RLS.
create function public.current_role_of(uid uuid) returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = uid
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_of(auth.uid()) = 'admin', false)
$$;

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_role_of(auth.uid()) in ('member', 'admin'), false)
$$;

create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path, language, is_federated, licence_number, licence_expires_on)
  on public.profiles to authenticated;

-- Directory visible to members: no contact data.
create view public.member_directory as
  select id, full_name, avatar_path, is_federated
  from public.profiles
  where role in ('member', 'admin') and public.is_member();
revoke all on public.member_directory from anon, authenticated;
grant select on public.member_directory to authenticated;

-- Create a profile on signup; the club admin email becomes admin.
create function public.handle_new_user() returns trigger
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
    case when lower(new.email) = 'adria.rebollo@gmail.com' then 'admin'::public.app_role else 'user'::public.app_role end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Membership requests.
create table public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null,
  phone text not null,
  is_federated boolean not null default false,
  motivation text not null default '',
  status public.request_status not null default 'pending',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index membership_requests_one_pending
  on public.membership_requests (user_id) where status = 'pending';

alter table public.membership_requests enable row level security;
create policy "requests: read own or admin" on public.membership_requests
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "requests: create own pending" on public.membership_requests
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
revoke all on public.membership_requests from anon, authenticated;
grant select, insert on public.membership_requests to authenticated;

-- Admin actions.
create function public.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
end;
$$;

create function public.approve_membership(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare req public.membership_requests;
begin
  perform public.assert_admin();
  update public.membership_requests
     set status = 'approved', decided_by = auth.uid(), decided_at = now()
   where id = request_id and status = 'pending'
  returning * into req;
  if req.id is null then raise exception 'request not pending'; end if;
  update public.profiles
     set role = 'member',
         full_name = case when full_name = '' then req.full_name else full_name end,
         phone = coalesce(phone, req.phone),
         is_federated = is_federated or req.is_federated
   where id = req.user_id and role = 'user';
end;
$$;

create function public.reject_membership(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  update public.membership_requests
     set status = 'rejected', decided_by = auth.uid(), decided_at = now()
   where id = request_id and status = 'pending';
  if not found then raise exception 'request not pending'; end if;
end;
$$;

create function public.assert_not_last_admin(target uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role_of(target) = 'admin'
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'last admin';
  end if;
end;
$$;

create function public.set_admin(user_id uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if value then
    update public.profiles set role = 'admin' where id = user_id;
  else
    perform public.assert_not_last_admin(user_id);
    update public.profiles set role = 'member' where id = user_id and role = 'admin';
  end if;
end;
$$;

create function public.remove_member(user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  perform public.assert_not_last_admin(user_id);
  update public.profiles set role = 'user' where id = user_id;
end;
$$;

revoke execute on function public.approve_membership(uuid), public.reject_membership(uuid),
  public.set_admin(uuid, boolean), public.remove_member(uuid) from public, anon;
grant execute on function public.approve_membership(uuid), public.reject_membership(uuid),
  public.set_admin(uuid, boolean), public.remove_member(uuid) to authenticated;

-- Avatars: public read, each user writes only under their own folder.
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
  on conflict (id) do nothing;

create policy "avatars: write own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: update own folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars: delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
