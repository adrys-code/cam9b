-- Android push notifications (FCM). The app stores each device's native FCM token here after login
-- and removes it on logout; the Edge Functions (service role) read the tokens to push the same
-- notices they email. Nobody else can read a token: not other members, not admins.

create table public.push_tokens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique check (length(token) between 1 and 4096),
  platform text not null default 'android' check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_tokens_user_id_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

create policy "push_tokens: read own" on public.push_tokens
  for select to authenticated using (user_id = auth.uid());
create policy "push_tokens: insert own" on public.push_tokens
  for insert to authenticated with check (user_id = auth.uid());
create policy "push_tokens: update own" on public.push_tokens
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "push_tokens: delete own" on public.push_tokens
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.push_tokens from anon, authenticated;
grant select, insert, delete on public.push_tokens to authenticated;
grant update (last_seen_at) on public.push_tokens to authenticated;
grant select, insert, update, delete on public.push_tokens to service_role;

-- Registers this device's token for the caller. A token is one device: if another account had it
-- (that account's logout didn't reach the server), it moves to the caller, which RLS alone can't do.
create function public.register_push_token(p_token text, p_platform text default 'android')
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_tokens (user_id, token, platform)
  values (auth.uid(), p_token, coalesce(p_platform, 'android'))
  on conflict (token) do update
    set user_id = auth.uid(), platform = excluded.platform, last_seen_at = now();
end;
$$;

-- Removes this device's token on logout (only if it is the caller's).
create function public.unregister_push_token(p_token text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- Per-user opt-out, set from the profile screen. Email notices are unaffected.
alter table public.profiles add column push_enabled boolean not null default true;
grant update (push_enabled) on public.profiles to authenticated;
