-- Who organizes an event (its creator), for the "Organitza" card on the event page: name and photo.
-- Members only, like the "Qui hi va" list: a non-member, even on a public event, gets no row; anon
-- cannot call it. Seeded events (created_by null) have no organizer.
create function public.event_organizer(p_event uuid)
returns table (full_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select pr.full_name, pr.avatar_path
    from public.events e
    join public.profiles pr on pr.id = e.created_by
   where e.id = p_event
     and public.is_member()
$$;
revoke execute on function public.event_organizer(uuid) from public, anon;
grant execute on function public.event_organizer(uuid) to authenticated;
