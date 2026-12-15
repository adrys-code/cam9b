-- The important point of an event's cover (the people, the summit), so every crop of it (the wide
-- hero, the 4:3 cards, the phone) keeps that point in view instead of the centre.
-- {"path": text, "x": number, "y": number}: x and y are percentages (0–100) of the photo's width
-- and height; path is the storage path of the photo the point was set on (the event cover, or the
-- crònica's first photo), so a point never applies to another photo after a change.
alter table public.events
  add column cover_focus jsonb,
  add constraint events_cover_focus check (
    cover_focus is null or (
      case
        when jsonb_typeof(cover_focus) <> 'object' then false
        when jsonb_typeof(cover_focus -> 'path') is distinct from 'string' then false
        when jsonb_typeof(cover_focus -> 'x') is distinct from 'number' then false
        when jsonb_typeof(cover_focus -> 'y') is distinct from 'number' then false
        else (cover_focus ->> 'x')::numeric between 0 and 100 and (cover_focus ->> 'y')::numeric between 0 and 100
      end
    )
  );

-- Read with the event by everyone who sees it; set by organizers and admins like the other event
-- columns (RLS: "organizer or admin update").
grant select (cover_focus) on public.events to anon, authenticated;
grant update (cover_focus) on public.events to authenticated;
