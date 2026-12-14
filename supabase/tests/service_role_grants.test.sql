begin;
create extension if not exists pgtap;
select plan(5);

-- The edge functions read and claim rows with the service role key.
select ok(has_table_privilege('service_role', 'public.profiles', 'select'), 'service_role can read profiles');
select ok(has_table_privilege('service_role', 'public.event_notices', 'update'), 'service_role can claim event notices');
select ok(has_table_privilege('service_role', 'public.gear_reservations', 'update'), 'service_role can claim gear reservations');
select ok(has_table_privilege('service_role', 'public.gear_items', 'select'), 'service_role can read gear items');
-- Tables created later by postgres get the same access.
create table public._grant_probe (id int);
select ok(has_table_privilege('service_role', 'public._grant_probe', 'select'), 'default privileges cover new tables');

select * from finish();
rollback;
