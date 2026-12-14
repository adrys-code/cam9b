-- Seed: the club's own public events: the 7th and 8th Rocobloc (popular bouldering day at the
-- Guineueta wall), each with a short report, and the 2026 open day at the Masia.
-- Texts come from the club's posters and posts. No member data. Safe to re-run.
-- Times are Madrid local: 16:00 CEST = 14:00 UTC; 19:00 CEST = 17:00 UTC.

insert into public.events (id, type, title, description, cover_path, starts_at, ends_at, location, discipline, is_public, created_by) values
  ('00000000-0000-4000-8000-000000002026', 'event', '8è Rocobloc · Blocada popular de 9 Barris',
   'Aquest 13 de juny tenim una cita al rocòdrom popular de 9 Barris, amb 24 blocs per a tots els nivells i moltíssim ambient! Organitzat pel CAM 9B, amb un agraïment especial a El Muro Guineueta. Com que abans farà molta calor, l''escalada començarà a les 16 h i s''allargarà fins a les 20 h. A partir de les 12 h, vermut popular i graellada oberta: porteu el vostre menjar, que nosaltres hi posem les brases! DJ set de William, servei de barra amb cervesa artesana de Scuma Beer i sorteig de material + samarreta.',
   '/seed/rocobloc_2026.jpg', '2026-06-13 14:00:00+00', '2026-06-13 18:00:00+00',
   'Plaça de Lluís Casassas (dalt del Parc de la Guineueta)', 'climbing', true, null),
  ('00000000-0000-4000-8000-000000002025', 'event', '7è Rocobloc · Blocada popular de 9 Barris',
   'I un any més el tornem a tenir aquí! El Rocobloc, la blocada popular de 9 Barris, es fa el 7 de juny. Aquest any, per evitar les calors, us esperem a partir de les 16 h, quan ja comença a fer ombra a la paret. 24 blocs per a tots els nivells. Sorteig de material per només 6 € amb obsequi exclusiu de la mà d''Izi Extreme. Servei de bar amb cervesa artesana i música tota la jornada amb William. Cartell: art de @xavimountain68.',
   '/seed/rocobloc_2025.jpg', '2025-06-07 14:00:00+00', '2025-06-07 19:00:00+00',
   'Plaça de Lluís Casassas (dalt del Parc de la Guineueta)', 'climbing', true, null),
  ('00000000-0000-4000-8000-000000000909', 'event', 'Vine a conèixer el CAM 9B',
   'T''agrada la muntanya, caminar, escalar i compartir aventures? El CAM 9B és un club de muntanya amb molts anys de trajectòria i volem obrir les portes a gent nova del barri que vulgui descobrir el club i acompanyar-nos a les sortides. Us convidem a un pica-pica informal a la Masia de la Guineueta per conèixer-nos, resoldre dubtes i explicar-vos com funciona el club: les activitats, el calendari de sortides i com apuntar-s''hi. Us hi esperem!',
   '/seed/jornada_informativa_2026.jpg', '2026-09-09 17:00:00+00', null,
   'Masia de la Guineueta', null, true, null)
on conflict (id) do nothing;

insert into public.outing_reports (event_id, body, photos) values
  ('00000000-0000-4000-8000-000000002026',
   'El 8è Rocobloc va omplir la paret de la Guineueta amb 24 blocs per a tots els nivells. Vam començar amb vermut i graellada al migdia i vam escalar de 16 a 20 h amb el DJ set de William, cervesa artesana i sorteig de material.',
   '{/seed/rocobloc_2026.jpg}'),
  ('00000000-0000-4000-8000-000000002025',
   'El 7è Rocobloc va reunir escaladors de tots els nivells als 24 blocs de la paret de la Guineueta, de 16 a 21 h, ja amb ombra. Hi va haver sorteig de material, cervesa artesana i música tota la jornada amb William.',
   '{/seed/rocobloc_2025.jpg}')
on conflict (event_id) do nothing;
