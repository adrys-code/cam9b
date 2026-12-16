-- Editable sections hold up to 3 photos, except the home's social-media grid (portada/xarxes),
-- whose six tiles are now the section's photos: up to 6 there. Same rules otherwise.
create function public.valid_section_photos(p jsonb, max_photos int) returns boolean
language sql immutable as $$
  select p is null or (
    jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= max_photos
    and not exists (
      select 1 from jsonb_array_elements(p) e
      where jsonb_typeof(e) <> 'object'
        or jsonb_typeof(e -> 'path') is distinct from 'string'
        or length(e ->> 'path') = 0
        or jsonb_typeof(e -> 'x') is distinct from 'number'
        or jsonb_typeof(e -> 'y') is distinct from 'number'
        or (e ->> 'x')::numeric not between 0 and 100
        or (e ->> 'y')::numeric not between 0 and 100
    )
  );
$$;

alter table public.page_sections drop constraint page_sections_photos_check;
alter table public.page_sections add constraint page_sections_photos_check
  check (public.valid_section_photos(photos, case when address = 'portada/xarxes' then 6 else 3 end));
drop function public.valid_section_photos(jsonb);
