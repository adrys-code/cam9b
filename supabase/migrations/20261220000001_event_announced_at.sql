-- A new event is announced once by push (notify-new-event). announced_at is the claim: the
-- function sets it with update ... where announced_at is null returning id, so two calls never
-- both send. Only the server (service role) writes it.
alter table public.events add column announced_at timestamptz;

-- Events that already exist were never meant to be announced: mark them, so calling the
-- function for an old event does nothing.
update public.events set announced_at = created_at;

-- authenticated has a table-wide insert grant on events (column updates are granted one by one,
-- and announced_at is not among them), so an insert could carry announced_at and block the
-- announcement. Clear it on insert: only the claim above ever sets it.
create function public.events_clear_announced_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.announced_at := null;
  return new;
end;
$$;

create trigger events_clear_announced_at
  before insert on public.events
  for each row execute function public.events_clear_announced_at();

-- No select or update grant for anon/authenticated: the column is server-only.
