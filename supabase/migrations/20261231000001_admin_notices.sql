-- Admins choose whether they get the notices they receive as admins (membership requests, gear
-- reservations and incidents, sign-ups to events without an organiser), by push and by email,
-- separately. Personal notices (their own sign-ups, reservations) always arrive.
alter table public.profiles
  add column admin_push_enabled boolean not null default true,
  add column admin_email_enabled boolean not null default true;
grant update (admin_push_enabled, admin_email_enabled) on public.profiles to authenticated;
