-- The crònicas seeded for the club events (8è and 7è Rocobloc, Roca'n'Beer) were placeholder text
-- nobody wrote: the owner asked to remove them. The events and their covers stay; the organizer
-- can now write a real crònica at /esdeveniments/<id>.
delete from public.outing_reports
 where event_id in ('00000000-0000-4000-8000-000000002026', '00000000-0000-4000-8000-000000002025',
                    '00000000-0000-4000-8000-000000001214');
