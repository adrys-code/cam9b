-- Link previews (WhatsApp, Telegram...) for every event, public or private: the Cloudflare
-- Pages Function (functions/events/[id].ts) calls this with the anon key. Owner decision: a
-- private event shares like a public one. Only title, description, start and cover leave the
-- table: no place, meeting point, gear, organizer or attendees.
create function public.event_share_preview(p_id uuid)
returns table (title text, description text, starts_at timestamptz, cover_path text)
language sql stable security definer set search_path = '' as $$
  select e.title, e.description, e.starts_at, e.cover_path
  from public.events e
  where e.id = p_id;
$$;

revoke all on function public.event_share_preview(uuid) from public;
grant execute on function public.event_share_preview(uuid) to anon, authenticated;
