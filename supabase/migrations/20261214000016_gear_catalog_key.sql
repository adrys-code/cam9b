-- Links a lendable item to an entry of the outing gear catalog (src/events/gearCatalog.ts), so an
-- outing's "Què cal portar" can tell members the club lends it. Optional; one item per catalog key.
-- (Numbered 000016: runs after 000015_outing_details; 000013/000014 are left to the place-map branch.)
alter table public.gear_items
  add column catalog_key text unique check (catalog_key ~ '^[A-Za-z0-9_]+$');

-- Read with the rest of the item (members only, by RLS); admins set it through the update policy.
grant update (catalog_key) on public.gear_items to authenticated;
