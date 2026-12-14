-- Seed: Roca'n'Beer (14 Dec 2024), the club's concert and craft-beer night at the Masia.
-- Text from the club's own post and poster. No member data. Safe to re-run.
-- 19:00 CET = 18:00 UTC.

insert into public.events (id, type, title, description, cover_path, starts_at, ends_at, location, location_lat, location_lng, is_public, created_by) values
  ('00000000-0000-4000-8000-000000001214', 'event', 'Roca''n''Beer · Concerts, DJs i cervesa artesana',
   'Iehhh, hem muntat això una mica perquè sí: perquè som de celebrar i perquè l''autogestió té aquestes coses! Si voleu col·laborar amb el projecte, veniu a fer una cervesa feta especialment per a l''ocasió amb els amics de Scuma Beer i a gaudir de les bandes locals: Jarana, Lxs Man Project i Los Perlas, amb DJ Ghetto con Botas i DJ Ridoo. Tot això serà, com sempre, a casa nostra: la Masia de la Guineueta, amb l''Ateneu Guineueta. A partir de les 19 h.',
   '/seed/rocanbeer_2024.jpg', '2024-12-14 18:00:00+00', null,
   'Masia de la Guineueta', 41.4376, 2.1693, true, null)
on conflict (id) do nothing;

insert into public.outing_reports (event_id, body, photos) values
  ('00000000-0000-4000-8000-000000001214',
   'El 14 de desembre de 2024 vam celebrar el Roca''n''Beer a la Masia de la Guineueta: concerts de Jarana, Lxs Man Project i Los Perlas, sessions de DJ Ghetto con Botas i DJ Ridoo, i cervesa artesana feta per a l''ocasió amb Scuma Beer. Organitzat pel CAM 9B amb la col·laboració de l''Ateneu Guineueta.',
   '{/seed/rocanbeer_2024.jpg}')
on conflict (event_id) do nothing;
