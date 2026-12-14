-- Edge functions (notify-event, notify-gear, gear-overdue) use the service role key.
-- In production, tables created by `postgres` only give service_role TRUNCATE/REFERENCES/TRIGGER
-- by default (newer Supabase projects), so every server-side read/claim failed with
-- "permission denied". The local stack grants more by default, which hid this.
-- service_role is the server-only secret key and bypasses RLS; give it the usual table access,
-- now and for tables created later.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
