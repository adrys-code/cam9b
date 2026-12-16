-- Web Push for the installed web app (iPhone/iPad home screen, Mac dock, desktop browsers).
-- Its "token" is the browser's PushSubscription JSON (endpoint + keys, well under 4096 chars),
-- stored with platform 'web' so the sender sends it through Web Push and never through FCM.
alter table public.push_tokens drop constraint push_tokens_platform_check;
alter table public.push_tokens
  add constraint push_tokens_platform_check check (platform in ('android', 'ios', 'web'));
