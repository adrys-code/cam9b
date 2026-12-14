-- Seed: the two real past official outings, with a placeholder report and their photo.
-- No member data: no creator, no attendees. Safe to re-run.

insert into public.events (id, type, title, starts_at, destination, discipline, is_public, created_by) values
  ('00000000-0000-4000-8000-000000001212', 'official_outing', 'CAM Vallibierna–Russell',
   '2026-12-12 07:00:00+00', 'Vallibierna–Russell', 'hiking', true, null),
  ('00000000-0000-4000-8000-000000001107', 'official_outing', 'CAM Pedraforca',
   '2026-11-07 07:00:00+00', 'Pedraforca', 'hiking', true, null)
on conflict (id) do nothing;

insert into public.outing_reports (event_id, body, photos) values
  ('00000000-0000-4000-8000-000000001212',
   'Sortida oficial del club a Vallibierna i el Russell. Aviat hi afegirem la crònica.',
   '{/seed/20261212_vallibierna.jpg}'),
  ('00000000-0000-4000-8000-000000001107',
   'Sortida oficial del club al Pedraforca. Aviat hi afegirem la crònica.',
   '{/seed/20261107_pedraforca.jpg}')
on conflict (event_id) do nothing;
