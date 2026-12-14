-- Review fixes: admin only on a confirmed email, avatar SELECT for upsert, keepalive ping.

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
  return new;
end;
$$;

create function public.handle_user_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
     and lower(new.email) = 'adria.rebollo@gmail.com' then
    update public.profiles set role = 'admin' where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function public.handle_user_confirmed();

create policy "avatars: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create function public.ping() returns int language sql stable as 'select 1';
revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
