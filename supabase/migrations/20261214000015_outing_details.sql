-- Outing details shown on the Sortida page: distance, elevation gain, duration, level notes,
-- itinerary, prices, transport and guide. All optional; the page hides what is missing.
-- The meeting time is the event start (starts_at), so there is no separate column for it.
-- Gear stays in events.gear: one checklist item per line.
alter table public.events
  add column distance_km numeric(6,1) check (distance_km >= 0),
  add column elevation_gain_m int check (elevation_gain_m >= 0),
  add column duration_text text,
  add column level_notes text,
  add column itinerary jsonb not null default '[]'::jsonb check (jsonb_typeof(itinerary) = 'array'),
  add column price_member text,
  add column price_guest text,
  add column transport text,
  add column guide text;

-- Same audience as the other public event columns; writes still go through the events RLS policies.
grant select (distance_km, elevation_gain_m, duration_text, level_notes, itinerary, price_member,
  price_guest, transport, guide)
  on public.events to anon, authenticated;
grant update (distance_km, elevation_gain_m, duration_text, level_notes, itinerary, price_member,
  price_guest, transport, guide)
  on public.events to authenticated;
