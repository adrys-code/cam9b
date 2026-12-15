-- Editable sections: admins edit the wrapper of any section of a public page (label, title,
-- accent and text per language, 1 or 2 columns, background, up to 3 photos with a focal point)
-- straight on the site. One row per edited section, keyed by a stable address "<page>/<section>"
-- (e.g. "portada/vine"). No row = the page as it ships. Inside a row, a missing text key or a
-- null cols/bg/photos keeps the default; an empty string hides that field.
-- The list of valid addresses lives in the app (src/sections/registry.ts), not here, so new
-- pages need no migration.

-- photos: [{"path": text, "x": 0–100, "y": 0–100}], at most 3. A check cannot hold a subquery,
-- hence an immutable function.
create function public.valid_section_photos(p jsonb) returns boolean
language sql immutable as $$
  select p is null or (
    jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= 3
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

-- texts: {"ca": {...}, "es": {...}}, each with only label/title/accent/text strings, within the
-- app's limits (src/sections/model.ts LIMITS).
create function public.valid_section_texts(t jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(t) = 'object'
    and not exists (select 1 from jsonb_object_keys(t) k where k not in ('ca', 'es'))
    and not exists (
      select 1 from jsonb_each(t) l
      where jsonb_typeof(l.value) <> 'object'
        or exists (
          select 1 from jsonb_each(l.value) f
          where f.key not in ('label', 'title', 'accent', 'text')
            or jsonb_typeof(f.value) <> 'string'
            or char_length(f.value #>> '{}') > case f.key when 'label' then 60 when 'text' then 1200 else 40 end
        )
    );
$$;

create table public.page_sections (
  address text primary key check (address ~ '^[a-z0-9-]+/[a-z0-9-]+$'),
  texts jsonb not null default '{}'::jsonb check (public.valid_section_texts(texts)),
  cols smallint check (cols in (1, 2)),
  bg text check (bg in ('paper', 'ink', 'mustard', 'photo')),
  photos jsonb check (public.valid_section_photos(photos)),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

-- Who and when come from the session, never from the client.
create function public.page_sections_stamp() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
create trigger page_sections_stamp before insert or update on public.page_sections
  for each row execute function public.page_sections_stamp();

alter table public.page_sections enable row level security;

-- Everyone (visitors too) reads them: they are part of the public pages.
create policy "page_sections: anyone reads" on public.page_sections
  for select to anon, authenticated using (true);
create policy "page_sections: admin insert" on public.page_sections
  for insert to authenticated with check (public.is_admin());
create policy "page_sections: admin update" on public.page_sections
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "page_sections: admin delete" on public.page_sections
  for delete to authenticated using (public.is_admin());

-- Column-level grants (as every table here): updated_by is not readable by visitors.
-- address is in the update grant because PostgREST's upsert sets every payload column on conflict.
revoke all on public.page_sections from anon, authenticated;
grant select (address, texts, cols, bg, photos, updated_at) on public.page_sections to anon, authenticated;
grant insert (address, texts, cols, bg, photos) on public.page_sections to authenticated;
grant update (address, texts, cols, bg, photos) on public.page_sections to authenticated;
grant delete on public.page_sections to authenticated;
grant select, insert, update, delete on public.page_sections to service_role;

-- Storage: section photos are public; only admins upload, replace or delete them (as gear-photos).
insert into storage.buckets (id, name, public) values ('section-photos', 'section-photos', true)
  on conflict (id) do nothing;

create policy "section-photos: admin read" on storage.objects
  for select to authenticated using (bucket_id = 'section-photos' and public.is_admin());
create policy "section-photos: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'section-photos' and public.is_admin());
create policy "section-photos: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'section-photos' and public.is_admin());
create policy "section-photos: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'section-photos' and public.is_admin());
