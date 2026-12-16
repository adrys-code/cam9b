begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Fixtures: organizer member A, member B.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000081', 'ra@test.cat', '{"full_name":"Anna Organitzadora"}', now()),
  ('00000000-0000-0000-0000-000000000082', 'rb@test.cat', '{"full_name":"Bernat Soci"}', now());
update public.profiles set role = 'member'
  where id in ('00000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000082');
insert into public.events (id, type, title, starts_at, is_public, created_by) values
  ('00000000-0000-0000-0000-0000000000b1', 'event', 'Sopar', now() + interval '3 days', false,
   '00000000-0000-0000-0000-000000000081');

create function pg_temp.notice(k text) returns text language sql as $$
  select case when sent_at is null then 'pending' else 'sent' end from public.event_notices
   where event_id = '00000000-0000-0000-0000-0000000000b1' and user_id = '00000000-0000-0000-0000-000000000082' and kind = k
$$;

-- Answers as member B (the rsvp itself runs as the user; the log is read back as postgres).
create function pg_temp.answer(going boolean) returns text language plpgsql as $$
declare s text;
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000082","role":"authenticated"}', true);
  s := public.rsvp('00000000-0000-0000-0000-0000000000b1', going)::text;
  reset role;
  return s;
end;
$$;

-- A first "No hi aniré" is no news: no notice.
select is(pg_temp.answer(false), 'not_going', 'answers not going');
select is(pg_temp.notice('not_going'), null, 'a first "not going" records no notice');

-- "Hi aniré" records a pending "going" notice for the organizer.
select is(pg_temp.answer(true), 'going', 'answers going');
select is(pg_temp.notice('going'), 'pending', 'going records a pending notice');

-- Pressing it again changes nothing: the notice already sent stays sent.
update public.event_notices set sent_at = now() where kind = 'going';
select pg_temp.answer(true);
select is(pg_temp.notice('going'), 'sent', 'going again (no change) records no new notice');

-- From going to not going: a pending "not_going" notice.
select pg_temp.answer(false);
select is(pg_temp.notice('not_going'), 'pending', 'going → not going records a pending notice');

-- The new kinds are allowed in the log; others still are not.
select lives_ok($$insert into public.event_notices (event_id, user_id, kind)
  values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000081', 'going')$$, 'going is a notice kind');
select throws_ok($$insert into public.event_notices (event_id, user_id, kind)
  values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000081', 'maybe')$$,
  '23514', null, 'unknown kinds are refused');

select * from finish();
rollback;
