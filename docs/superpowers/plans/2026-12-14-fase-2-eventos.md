# Fase 2 · Eventos, calendario y Sortides — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Events with their own page, a calendar, sign-ups with organizer approval, WhatsApp sharing, email notices, and a public "Sortides" section with the two real past outings.

**Architecture:** Supabase tables + RLS + `security definer` SQL functions hold every rule and state transition (tested with pgTAP). The Expo app has a thin typed API layer per domain (`src/events`, `src/sortides`), pure helpers for the logic worth unit-testing (actions per role, dates in Madrid time, share message, month grid), and screens under `src/app/events` and `src/app/sortides`. Emails go through a new Edge Function `notify-event`.

**Tech Stack:** Expo SDK 58 / expo-router (static web export), React 19 + React Compiler, TypeScript 6 strict, zod 4, react-hook-form 7, i18next, Supabase (Postgres 17, Storage, Edge Functions/Deno + nodemailer), jest-expo + RNTL 14, pgTAP.

**Spec:** `docs/superpowers/specs/2026-12-14-fase-2-eventos-design.md` (extends `docs/superpowers/specs/2026-12-14-cam9b-design.md` §3.4, §3.4b, §7).

## Global Constraints

- Free services only; no new paid dependency. Prefer libraries already in `package.json` (expo-image-manipulator, expo-image-picker, expo-image are there).
- Every user-visible string in `src/i18n/ca.json` **and** `es.json`. Catalan is the default.
- RLS on every new table; functions `security definer set search_path = ''`; revoke from `public`/`anon` unless anon access is intended.
- React Compiler lint: no `watch` (use `useWatch`), no setState inside effects (use `useLoader` from `src/lib/useLoader.ts`), no impure calls in render.
- RNTL v14 is async: `await render(...)`, `await fireEvent.press(...)`.
- Static web export: pages fetch data on the client; nothing that depends on window size/locale in the first render (use `useWide`/`useHydrated` from `src/public/useWide.ts`). Use one style object (not an array) on expo-router `Link`.
- Dates are stored as `timestamptz` and shown in `Europe/Madrid`.
- Public repo: no secrets, no member data in seeds (seed outings carry no attendees).
- Commit format `type(scope): description`, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Gate for every task: `pnpm lint && pnpm typecheck && pnpm test -- --ci` green; DB tasks also `npx supabase db reset && npx supabase test db` green. After a schema change run `pnpm db:types`.

## Review Focus

1. Dates typed in Madrid time across DST (`2026-07-01 08:00` → `06:00Z`; `2026-12-12 08:00` → `07:00Z`) — test in Task 3.
2. A non-member (role `user`) or anon reaching a private event/outing URL must not see it, its links or its participants, and cannot join a private outing — pgTAP in Task 1, page state in Task 6.
3. The WhatsApp link leaks to someone not accepted (pending/rejected/anon) — pgTAP in Task 1.
4. Full outing: joining past `max_places` still works and shows "en espera" — pgTAP + `availableActions` test.
5. Dynamic routes on Cloudflare (`/events/<uuid>`, `/sortides/<uuid>`) must not 404 after a hard refresh — `public/_redirects` + export check in Task 9.

---

### Task 1: Database — events, participants, links, reports, storage

**Files:**
- Create: `supabase/migrations/20261214000003_events.sql`
- Create: `supabase/tests/events.test.sql`
- Modify: `src/lib/database.types.ts` (regenerated with `pnpm db:types`)

**Interfaces:**
- Consumes: `public.profiles`, `public.is_member()`, `public.is_admin()` (base migration).
- Produces (later tasks rely on these exact names):
  - enums `public.event_type` = `meeting | official_outing | private_outing | event`; `public.participant_status` = `pending | accepted | rejected | going | not_going`.
  - table `public.events(id uuid pk, type event_type, title text, description text default '', cover_path text, starts_at timestamptz, ends_at timestamptz null, location text default '', destination text default '', meeting_point text default '', gear text default '', difficulty text default '', max_places int null check > 0, discipline text null check in ('hiking','trail','climbing','ski','other'), is_public bool, minutes_text text null, minutes_path text null, created_by uuid null references profiles on delete set null, created_at, updated_at)`; check `ends_at is null or ends_at >= starts_at`; title not blank.
  - trigger forcing `is_public`: `official_outing` → true, `private_outing` → false (insert and update).
  - table `public.event_links(event_id uuid pk references events on delete cascade, whatsapp_url text check (whatsapp_url like 'https://chat.whatsapp.com/%'))`.
  - table `public.event_participants(event_id, user_id references profiles on delete cascade, status participant_status, created_at default now(), decided_at, primary key(event_id, user_id))`.
  - table `public.outing_reports(event_id uuid pk references events on delete cascade, body text default '', wikiloc_url text, album_url text, photos text[] default '{}' check (cardinality(photos) <= 6), attendee_ids uuid[] default '{}', guests text default '', updated_by uuid, updated_at)`.
  - helper `public.can_see_event(p_event uuid) returns boolean` (public, or member, or creator) and `public.is_event_organizer(p_event uuid) returns boolean` (creator or admin).
  - RPCs (all `security definer`, executable by `authenticated`; `event_counts` also by `anon`):
    - `join_outing(p_event uuid) returns participant_status` — only outing types; private needs member; event must start in the future; inserts `pending`; if a row exists returns its status unchanged. Errors: `'not allowed'`, `'event closed'`.
    - `rsvp(p_event uuid, p_going boolean) returns participant_status` — only `meeting`/`event`; member, or any authenticated user when the event is public; upserts `going`/`not_going`.
    - `leave_event(p_event uuid) returns participant_status` — deletes the caller's row, returns the previous status (null if none).
    - `decide_participant(p_event uuid, p_user uuid, p_accept boolean) returns void` — organizer/admin only; outing types only; sets `accepted`/`rejected` + `decided_at` (may change a previous decision).
    - `event_participant_list(p_event uuid) returns table(user_id uuid, full_name text, avatar_path text, is_member boolean, is_federated boolean, status participant_status, created_at timestamptz)` — organizer/admin: all rows ordered by `created_at`; members: only `accepted`/`going`; anyone else: no rows.
    - `event_counts(p_event uuid) returns table(accepted int, pending int, going int)` — anyone who `can_see_event`.
    - `report_attendees(p_event uuid) returns table(user_id uuid, full_name text, avatar_path text)` — members only (names are private).
  - Storage buckets: `event-covers` (public), `report-photos` (public), `minutes` (private, read = `is_member()`); each user writes only under `<auth.uid()>/…` (insert/update/delete + select-own, like avatars).
- RLS summary: `events` select for anon+authenticated `using (public.can_see_event(id))`… (write the predicate inline on the row: `is_public or public.is_member() or created_by = auth.uid()`); insert `is_member() and created_by = auth.uid()`; update/delete `created_by = auth.uid() or is_admin()`. Column grant for update excludes `created_by`, `id`, `created_at`. `event_links` select: organizer/admin or caller has an `accepted` row; write: organizer/admin. `event_participants` select: own row or organizer/admin; no direct writes. `outing_reports` select when `can_see_event(event_id)`; insert/update when `is_event_organizer(event_id)`.

- [ ] **Step 1: Write the failing pgTAP test** `supabase/tests/events.test.sql` with fixtures (confirmed users: admin `adria.rebollo@gmail.com`, member A (organizer), member B, plain user C; switch identities with `set local role authenticated; set local request.jwt.claims = '{"sub":"…","role":"authenticated"}'` as in `review_fixes.test.sql`). Assertions (one `is`/`ok`/`throws_ok` each):
  1. official_outing inserted with `is_public = false` ends up public; private_outing with `true` ends up private.
  2. anon sees the public outing and not the private one.
  3. user C (not member) cannot see the private outing; member B can.
  4. user C cannot insert an event (`throws_ok`, RLS 42501).
  5. member A inserts an outing with `created_by = A`.
  6. C `join_outing(official)` → `pending`; C `join_outing(private)` throws `not allowed`.
  7. `join_outing` twice returns the same status, one row.
  8. With `max_places = 1` and one accepted, B can still join → `pending` (warning, not a block).
  9. B cannot call `decide_participant` on A's outing (throws); A accepts C → C's status `accepted`.
  10. WhatsApp link: C (accepted) sees it; B (pending) does not; anon does not.
  11. `event_participant_list`: A gets all rows; B (member) only accepted; C (non-member) gets 0 rows.
  12. `rsvp` on a meeting by C (non-member, meeting private) throws; by B returns `going`.
  13. `leave_event` by C returns `accepted` and removes the row.
  14. `join_outing` on an event that already started throws `event closed`.
  15. `outing_reports`: A can upsert the report of their event; B cannot; anon can read the report of the public outing.
  16. `report_attendees` returns rows for B (member) and 0 rows for anon.
  17. `event_counts` callable by anon for the public outing.

- [ ] **Step 2: Run to verify it fails**
Run: `npx supabase db reset >/dev/null && npx supabase test db`
Expected: FAIL (relation/function does not exist).

- [ ] **Step 3: Write the migration** `20261214000003_events.sql` implementing the Interfaces above.

- [ ] **Step 4: Run to verify it passes**
Run: `npx supabase db reset >/dev/null && npx supabase test db`
Expected: `Result: PASS` (all files).

- [ ] **Step 5: Regenerate types and run the app gate**
Run: `pnpm db:types && pnpm lint && pnpm typecheck && pnpm test -- --ci`
Expected: all green.

- [ ] **Step 6: Commit** `feat(db): events, participants, links, outing reports`

---

### Task 2: Seed the two real past outings

**Files:**
- Create: `supabase/migrations/20261214000004_seed_outings.sql`
- Create: `public/seed/20261212_vallibierna.jpg`, `public/seed/20261107_pedraforca.jpg` (from `assets/seed/`; Pedraforca recompressed with `sips -Z 1600 -s formatOptions 70`, target < 400 KB)
- Modify: `supabase/tests/events.test.sql` (add 1 assertion)

**Interfaces:**
- Produces: two `official_outing` rows with fixed ids `00000000-0000-4000-8000-000000001212` (title `CAM Vallibierna–Russell`, starts `2026-12-12 07:00:00+00`) and `00000000-0000-4000-8000-000000001107` (title `CAM Pedraforca`, starts `2026-11-07 07:00:00+00`), `created_by` null, each with an `outing_reports` row whose `photos = '{/seed/<file>.jpg}'`, `body` a short placeholder in Catalan to be edited by the club, no attendees. Insert with `on conflict do nothing` so re-running is safe.

- [ ] **Step 1: Add the failing assertion** to `events.test.sql`: anon sees exactly the 2 seeded outings with a report (`select count(*) from public.outing_reports r join public.events e on e.id = r.event_id where e.id in (...)` = 2). Bump `plan(n)`.
- [ ] **Step 2:** `npx supabase db reset >/dev/null && npx supabase test db` → FAIL on the new assertion.
- [ ] **Step 3:** Write the seed migration; copy/compress the photos into `public/seed/`.
- [ ] **Step 4:** Same command → PASS. Check `ls -la public/seed` sizes (< 400 KB each).
- [ ] **Step 5: Commit** `feat(db): seed the Vallibierna and Pedraforca outings`

---

### Task 3: Events domain library

**Files:**
- Create: `src/events/types.ts`, `src/events/dates.ts`, `src/events/actions.ts`, `src/events/share.ts`, `src/events/schema.ts`, `src/events/api.ts`
- Test: `src/events/__tests__/dates.test.ts`, `actions.test.ts`, `share.test.ts`, `schema.test.ts`, `api.test.ts`

**Interfaces:**
- Consumes: generated `Database` types (Task 1); `supabase` client; `Role` from `src/auth/AuthProvider.tsx`.
- Produces:
  - `types.ts`: `EventType`, `ParticipantStatus`, `EventRow` (= `Tables['events']['Row']`), `Participant` (row of `event_participant_list`), `EventCounts = { accepted: number; pending: number; going: number }`, `OUTING_TYPES: EventType[]`, `isOuting(t: EventType): boolean`.
  - `dates.ts`: `madridToUtc(date: string /*YYYY-MM-DD*/, time: string /*HH:MM*/): string /*ISO*/`; `utcToMadridParts(iso: string): { date: string; time: string }`; `formatEventDate(startsAt: string, endsAt: string | null, lang: 'ca' | 'es'): string` (Intl, `timeZone: 'Europe/Madrid'`); `isPast(iso: string, now?: Date): boolean`.
  - `actions.ts`: `type EventAction = 'join' | 'leave' | 'going' | 'notGoing' | 'login' | 'becomeMember' | 'manage' | 'edit' | 'writeReport' | 'uploadMinutes'`; `availableActions(input: { type: EventType; isPublic: boolean; role: Role; myStatus: ParticipantStatus | null; isOrganizer: boolean; past: boolean }): EventAction[]`.
  - `share.ts`: `eventUrl(siteUrl: string, id: string): string` → `${siteUrl}/events/${id}`; `buildShareMessage(e: Pick<EventRow,'id'|'title'|'starts_at'|'ends_at'|'destination'|'meeting_point'|'type'>, lang: 'ca'|'es', siteUrl: string): string`; `whatsappShareUrl(text: string): string` → `https://wa.me/?text=` + `encodeURIComponent(text)`; `shareEvent(message: string): Promise<void>` (web → `Linking.openURL(whatsappShareUrl)`, native → `Share.share({ message })`).
  - `schema.ts`: `eventSchema` (zod) and `EventFormValues` with `type, title, description, date, time, endDate?, endTime?, location, destination, meetingPoint, gear, difficulty, maxPlaces?, discipline?, isPublic, whatsappUrl?`; `toEventInsert(v: EventFormValues): EventInput`; `EventInput` = the DB insert shape minus `created_by`, plus `whatsapp_url: string | null`.
  - `api.ts`: `EventError(key)`; `listEvents(from: Date, to: Date): Promise<EventRow[]>`; `listUpcoming(limit: number): Promise<EventRow[]>`; `getEvent(id): Promise<EventRow | null>`; `createEvent(input: EventInput): Promise<string>`; `updateEvent(id, input: EventInput): Promise<void>`; `deleteEvent(id): Promise<void>`; `getWhatsappLink(id): Promise<string | null>`; `getMyStatus(id): Promise<ParticipantStatus | null>`; `getCounts(id): Promise<EventCounts>`; `listParticipants(id): Promise<Participant[]>`; `joinOuting(id): Promise<ParticipantStatus>`; `rsvp(id, going: boolean): Promise<ParticipantStatus>`; `leaveEvent(id): Promise<void>`; `decideParticipant(id, userId, accept: boolean): Promise<void>`; `uploadEventCover(userId, uri): Promise<string>`; `coverUrl(path: string | null): string | null`; `saveMinutes(id, input: { text?: string; fileUri?: string; userId: string }): Promise<void>`; `minutesFileUrl(path): Promise<string | null>` (signed URL). Notices: after `joinOuting` (new pending) → invoke `notify-event` `{ eventId, userId, kind: 'signup' }`; after `decideParticipant` → `'accepted' | 'rejected'`; after `leaveEvent` when previous status was `accepted` → `'left'`. Best-effort like `src/membership/api.ts`.
  - Errors map: `'not allowed'` → `events.errors.notAllowed`, `'event closed'` → `events.errors.closed`, else `common.error`.

- [ ] **Step 1: Write the failing tests:**
  - `dates.test.ts`: `madridToUtc('2026-12-12','08:00') === '2026-12-12T07:00:00.000Z'`; `madridToUtc('2026-07-01','08:00') === '2026-07-01T06:00:00.000Z'`; `utcToMadridParts('2026-07-01T06:00:00.000Z')` → `{ date: '2026-07-01', time: '08:00' }`; `formatEventDate('2026-12-12T07:00:00Z', null, 'ca')` contains `12` and `08:00`; `isPast('2020-01-01T00:00:00Z') === true`.
  - `actions.test.ts`: anon on public official outing → `['login']`; user (non-member) on official outing, no status → contains `join`; same with `pending` → contains `leave`, not `join`; user on private outing → `['becomeMember']`; member on meeting, no status → contains `going` and `notGoing`; organizer → contains `manage` and `edit`; organizer of a past outing → contains `writeReport`, not `join`; organizer of a past meeting → contains `uploadMinutes`; anyone on a past event never gets `join`/`going`.
  - `share.test.ts`: message contains the title, `https://cam9b.pages.dev/events/e1`, the destination when present; `whatsappShareUrl('a b&c')` → `https://wa.me/?text=a%20b%26c`.
  - `schema.test.ts`: blank title rejected; end before start rejected; `maxPlaces: 0` rejected; `whatsappUrl: 'https://example.com'` rejected and `https://chat.whatsapp.com/AbC` accepted; `toEventInsert` converts `date/time` with `madridToUtc` and empty strings to `null` for optional fields.
  - `api.test.ts` (mock `@/lib/supabase` like `src/membership/__tests__/api.test.ts`): `joinOuting` calls `rpc('join_outing', { p_event: 'e1' })` and invokes `notify-event` with `kind: 'signup'`; `leaveEvent` sends `'left'` only when rpc returned `'accepted'`; rpc error message `not allowed` → throws `EventError` with key `events.errors.notAllowed`.
- [ ] **Step 2:** `pnpm jest src/events` → FAIL (modules missing).
- [ ] **Step 3:** Implement the six files. `madridToUtc`: compute the Madrid offset for that instant with `Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hourCycle: 'h23', ... }).formatToParts` and correct once (DST-safe).
- [ ] **Step 4:** `pnpm jest src/events` → PASS; full gate green.
- [ ] **Step 5: Commit** `feat(events): domain library (dates, actions, share, schema, api)`

---

### Task 4: `notify-event` Edge Function + emails

**Files:**
- Create: `supabase/functions/_shared/mailer.ts` (move `send()` out of `notify-membership`), `supabase/functions/_shared/eventEmail.ts`, `supabase/functions/notify-event/index.ts`
- Modify: `supabase/functions/notify-membership/index.ts` (import `send` from `_shared/mailer.ts`), `.github/workflows/deploy.yml` (also `supabase functions deploy notify-event --project-ref "$SUPABASE_PROJECT_REF" --yes`), `tsconfig.json` exclude if needed (`supabase/functions/*/index.ts` is already excluded; keep `_shared/*.ts` type-checkable — no Deno-only imports there except in `mailer.ts`, which must also be excluded)
- Test: `supabase/functions/_shared/__tests__/eventEmail.test.ts`

**Interfaces:**
- Consumes: tables/RPC from Task 1; SMTP secrets (`SMTP_*`, `SITE_URL`) already set.
- Produces: `type EventEmailKind = 'signup' | 'accepted' | 'rejected' | 'left'`; `buildEventEmail(kind, lang: 'ca'|'es', p: { eventTitle: string; eventUrl: string; personName: string; whatsappUrl?: string | null }): { subject: string; text: string }`. Function body `{ eventId: string; userId: string; kind: EventEmailKind }`; recipients: `signup`/`left` → organizer (`events.created_by`; if null, admins); `accepted`/`rejected` → the participant. Caller checks: `signup` and `left` → caller == `userId` (`signup` also requires the row is `pending`; `left` requires no row); `accepted`/`rejected` → caller is organizer/admin and the row status equals `kind`.

- [ ] **Step 1: Failing test** `eventEmail.test.ts`: `accepted` in `ca` includes the event title, the event URL and the WhatsApp URL when given, and omits any WhatsApp line when `null`; `signup` in `es` includes the person's name; subjects differ per kind; all four kinds exist in both languages.
- [ ] **Step 2:** `pnpm jest supabase/functions` → FAIL.
- [ ] **Step 3:** Implement `eventEmail.ts`, `mailer.ts`, `notify-event/index.ts` (same structure/CORS/caller check pattern as `notify-membership`), update `notify-membership` and `deploy.yml`.
- [ ] **Step 4:** Tests PASS; smoke: `npx supabase functions serve` is not required — instead `npx supabase start` already serves functions; call `curl -s -X POST http://127.0.0.1:54321/functions/v1/notify-event -H "Authorization: Bearer <anon>" -d '{}'` → `401`/`400` (not 500). Full gate green. YAML still parses (`node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/deploy.yml','utf8'))"`).
- [ ] **Step 5: Commit** `feat(events): email notices via notify-event function`

---

### Task 5: Calendar page + home preview

**Files:**
- Create: `src/events/monthGrid.ts`, `src/events/EventCard.tsx`, `src/app/calendari.tsx`
- Modify: `src/public/HomeSections.tsx` (`CalendarPreview` shows next 3 visible events + "Veure el calendari" link), i18n files
- Test: `src/events/__tests__/monthGrid.test.ts`, `src/events/__tests__/calendar.test.tsx`

**Interfaces:**
- Consumes: `listEvents`, `listUpcoming`, `formatEventDate`, `EventRow` (Task 3).
- Produces: `buildMonthGrid(year: number, month0: number): (string | null)[][]` (weeks Monday-first, `YYYY-MM-DD` or `null` padding); `EventCard({ event }: { event: EventRow })` (title, type badge, Madrid date, location; `Link` to `/events/<id>`); route `/calendari` with a type filter (`all | outings | meetings | events`), list of upcoming and a month view with prev/next month; tapping a day lists that day's events.

- [ ] **Step 1: Failing tests:** `buildMonthGrid(2026, 11)` (December 2026) → first week `[null, '2026-12-01', … '2026-12-06']` (Dec 1 2026 is a Tuesday), 5 weeks, last cell of last week `null`-padded after `'2026-12-31'`; `calendar.test.tsx` (mock `@/events/api`): renders event titles from `listUpcoming`, filter "Sortides" hides a `meeting`, empty state text `events.calendar.empty` when no events.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; reuse `Section`, tokens, `useWide`.
- [ ] **Step 4:** PASS; existing `home.test.tsx` updated for the new preview (mock `@/events/api` → `listUpcoming` resolves `[]` shows `public.calendarEmpty`); gate green.
- [ ] **Step 5: Commit** `feat(events): calendar page and home preview`

---

### Task 6: Event page

**Files:**
- Create: `src/app/events/[id].tsx`, `src/events/EventDetails.tsx`, `src/events/ParticipationPanel.tsx`, `src/events/OrganizerPanel.tsx`, `src/events/MinutesSection.tsx`
- Modify: i18n files
- Test: `src/events/__tests__/eventPage.test.tsx`

**Interfaces:**
- Consumes: Task 3 API + `availableActions`, `buildShareMessage`, `shareEvent`; `useAuth()`; `env.siteUrl`.
- Produces: route `/events/<id>`: cover, type badge, title, date, location/destination/meeting point/gear/difficulty/places ("3/10 places" from `getCounts`, "en espera" label when accepted ≥ max_places); description; buttons from `availableActions`; WhatsApp group link box when `getWhatsappLink` returns a value; "Compartir a WhatsApp" button for everyone who can see the event; organizer panel listing `listParticipants` with accept/reject and member/federated badges; minutes section for meetings (text or file, upload by organizer after the meeting, read by members); link to `/sortides/<id>` when a report exists, or "Escriure la crònica" for the organizer of a past outing. Not found / not allowed → a friendly message with login link (anon) or "només per a socis" (non-member).

- [ ] **Step 1: Failing tests** (mock `@/events/api`, `@/auth/AuthProvider`, `expo-router` with `useLocalSearchParams` → `{ id: 'e1' }`): anon on public outing sees title and a "Entra per apuntar-t'hi" button; user presses "M'hi apunto" → `joinOuting('e1')` called and status text "Pendent" shown; organizer sees the participant names and pressing "Acceptar" calls `decideParticipant('e1','u2',true)`; WhatsApp link rendered only when `getWhatsappLink` resolves a URL; `getEvent` → `null` shows `events.notFound`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; gate green.
- [ ] **Step 5: Commit** `feat(events): event page with sign-up, management and sharing`

---

### Task 7: Create / edit event form

**Files:**
- Create: `src/events/EventForm.tsx`, `src/app/events/new.tsx`, `src/app/events/[id]/edit.tsx`
- Modify: i18n files; `src/events/api.ts` only if a helper is missing
- Test: `src/events/__tests__/EventForm.test.tsx`

**Interfaces:**
- Consumes: `eventSchema`, `toEventInsert`, `createEvent`, `updateEvent`, `uploadEventCover`, `pickImage` (`src/profile/avatar.ts`), `useRequireRole('member')`.
- Produces: `EventForm({ initial?: EventFormValues; onSubmit(values: EventFormValues, coverUri: string | null): Promise<void> })`. **Adrià (2026-12-14): creating starts with a two-card choice "Sortida" (then Oficial / Privada) or "Esdeveniment" (then Reunió / Altres = `event`)**; the route `/events/new` accepts `?kind=sortida|esdeveniment` to preselect. Type picker first; outing-only fields (destination, meeting point, gear, difficulty, max places, discipline, WhatsApp link) only for outing types; "Públic" toggle only for `meeting`/`event` (default off); date as `YYYY-MM-DD` and time as `HH:MM` text fields (same ruling as the licence date in phase 1). `new` → creates and navigates to `/events/<id>`; `edit` loads the event + link, only organizer/admin, saves and returns.

- [ ] **Step 1: Failing tests:** choosing "Sortida oficial" shows the destination and WhatsApp fields, "Reunió" hides them and shows "Públic"; submitting a valid outing calls `onSubmit` with `title`, `date`, `time`; blank title shows the translated error; invalid WhatsApp URL shows `events.errors.whatsapp`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (react-hook-form + `zodResolver` + `useWatch` for `type`).
- [ ] **Step 4:** PASS; gate green.
- [ ] **Step 5: Commit** `feat(events): create and edit events`

---

### Task 8: Sortides (crónicas)

**Files:**
- Create: `src/sortides/api.ts`, `src/sortides/photos.ts`, `src/sortides/ReportCard.tsx`, `src/sortides/ReportForm.tsx`, `src/app/sortides/index.tsx`, `src/app/sortides/[id].tsx`, `src/app/sortides/[id]/edit.tsx`
- Modify: `src/public/HomeSections.tsx` (new `SortidesPreview`: last 3 + "Veure totes les sortides"), `src/app/(public)/index.tsx`, i18n files
- Test: `src/sortides/__tests__/photos.test.ts`, `src/sortides/__tests__/sortides.test.tsx`

**Interfaces:**
- Consumes: `outing_reports`, `report_attendees`, `listParticipants` (Task 1/3), `formatEventDate`.
- Produces: `ReportSummary = { eventId: string; title: string; startsAt: string; cover: string | null }`; `listReports(limit?: number): Promise<ReportSummary[]>` (newest first, joins `events`); `getReport(eventId): Promise<(OutingReportRow & { event: EventRow }) | null>`; `saveReport(eventId, input: { body: string; wikilocUrl: string | null; albumUrl: string | null; photos: string[]; attendeeIds: string[]; guests: string; }): Promise<void>` (upsert); `listAttendees(eventId): Promise<{ user_id: string; full_name: string; avatar_path: string | null }[]>`; `photos.ts`: `photoUrl(p: string): string` (`/…` or `http…` returned as is; otherwise public URL in `report-photos`), `compressAndUpload(userId: string, uri: string): Promise<string>` (expo-image-manipulator: resize to max 1600 px on the long side, JPEG 0.7). Routes: `/sortides` list (cover = first photo), `/sortides/<eventId>` (title, date, link back to `/events/<eventId>`, body, Wikiloc link, album link, photo gallery, attendees only for members + guests text), `/sortides/<eventId>/edit` for organizer/admin (max 6 photos, attendee checklist defaulting to accepted participants).

- [ ] **Step 1: Failing tests:** `photoUrl('/seed/x.jpg') === '/seed/x.jpg'`, `photoUrl('https://a/b.jpg')` unchanged, `photoUrl('u1/p.jpg')` contains `/storage/v1/object/public/report-photos/u1/p.jpg`; `sortides.test.tsx` (mock api): list renders two report titles newest first; detail shows Wikiloc and album links and hides attendee names when role is `user`/`anon`, shows them for `member`; edit form refuses a 7th photo (button disabled / message `sortides.maxPhotos`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; gate green.
- [ ] **Step 5: Commit** `feat(sortides): outing reports pages and home section`

---

### Task 9: Navigation, hosting rewrites, end-to-end check

**Files:**
- Create: `public/_redirects`
- Modify: `src/public/PublicHeader.tsx` (nav: Qui som / Activitats anchors stay; **"Esdeveniments"/"Eventos" → `/calendari` replaces "Calendari"**, new "Sortides"/"Salidas" → `/sortides`; members also get a "+ Crear" button → `/events/new`), `scripts/check-web-export.mjs` (fail if `public/_redirects` rules are missing from `dist/_redirects` or a dynamic route html is absent), `docs/RUNBOOK.md` (new function, buckets), i18n
- Test: `src/public/__tests__/home.test.tsx` (header links), export check

**Interfaces:**
- Consumes: everything above.
- Produces: `public/_redirects` with Cloudflare rewrites (status 200) for every dynamic route that the export emits, e.g. `/events/:id  /events/[id]  200`, `/events/:id/edit  /events/[id]/edit  200`, `/sortides/:id  /sortides/[id]  200`, `/sortides/:id/edit  /sortides/[id]/edit  200` (verify the exact emitted file names in `dist/` first; `/events/new` must keep resolving to `new.html` — put static rules before dynamic ones).

- [ ] **Step 1: Failing check:** extend `check-web-export.mjs` so it fails when `dist/_redirects` is missing or lacks a rule for each `dist/**/[*].html`; run `pnpm export:web` → FAIL.
- [ ] **Step 2:** Add `public/_redirects` and header links; `pnpm export:web` → `web export OK`.
- [ ] **Step 3:** End-to-end against the local stack (`npx supabase start`, `pnpm web` or the exported `dist/` served with `python3 -m http.server`) in Chrome: register two users via Mailpit, make one member through admin, create an official outing with a WhatsApp link, sign up with the other user, accept, see the link, share message opens `wa.me`, write the crónica with a photo, see it on `/sortides` and on the home page. Note any defect and fix it with a test first.
- [ ] **Step 4:** Full gate + `npx supabase db reset && npx supabase test db` green.
- [ ] **Step 5: Commit** `feat(web): navigation, Cloudflare rewrites for event and outing pages`

---

### Task 10: Branded HTML emails (Adrià, 2026-12-14: "los emails son bastante feos y sin logos")

**Files:** `supabase/templates/confirm.html`, `supabase/templates/recovery.html`, `supabase/functions/_shared/emailLayout.ts`, `membershipEmail.ts`, `eventEmail.ts`, `mailer.ts` (optional `html`), both functions' `index.ts`, `public/email/logo.png`, RUNBOOK note.

**Interfaces:** `renderEmail({ lang, title, paragraphs, button?, footerNote? }): string`, `escapeHtml(s)`; builders return `{ subject, text, html }`. Palette Bosc, logo PNG at `https://cam9b.pages.dev/email/logo.png`. After deploy, production Auth templates must be re-sent via the Management API.

- [ ] Tests first (html contains logo URL, button link, escapes user text) → implement → gate → commit `feat(email): branded HTML emails with the club logo`.

---

### Task 11: Header logo, activity photo carousels, Rocobloc seeds (Adrià, 2026-12-14)

**Files:** `src/public/PublicHeader.tsx` (bigger logo, 64 px, with the wordmark "CAM 9 Barris" next to it, on wide and narrow layouts), `src/public/ActivityCarousel.tsx` + `src/public/activityPhotos.ts`, `src/public/HomeSections.tsx` (`ActivitiesBand` cards show a small swipeable/auto-advancing photo carousel when the activity has photos, otherwise the current icon), `public/activities/<activity>/*.jpg`, `supabase/migrations/20261214000005_seed_rocobloc.sql`, `supabase/tests/events.test.sql`.

**Interfaces:** `ACTIVITY_PHOTOS: Record<'hiking' | 'trail' | 'climbing' | 'gear', string[]>` (static URLs; initial: hiking = the two seed outing photos, climbing = the two Rocobloc posters, trail/gear = []); `ActivityCarousel({ photos: string[]; label: string })` (accessible, dots, no new dependency; first render identical on server and client). Rocobloc seeds: two public `event` rows, `00000000-0000-4000-8000-000000002026` "8è Rocobloc · Blocada popular de 9 Barris" 2026-06-13 16:00–20:00 Madrid, and `00000000-0000-4000-8000-000000002025` "7è Rocobloc · Blocada popular de 9 Barris" 2025-06-07 16:00–21:00 Madrid, location "Plaça de Lluís Casassas (dalt del Parc de la Guineueta)", `cover_path` `/seed/rocobloc_2026.jpg` / `/seed/rocobloc_2025.jpg`, description from the posters (24 blocs per a tots els nivells, sorteig de material, samarreta 8 € / 6 €, DJ William, bar amb cervesa artesana; 2026 also: vermut popular i graellada oberta a partir de les 12 h). Past `event`s may also have an outing report (no DB change needed if reports aren't type-restricted; verify with a pgTAP assertion).

- [ ] Tests first (pgTAP: both Rocobloc events visible to anon; header renders the wordmark; carousel shows dots for 2 photos and nothing extra for 0) → implement → gate → commit `feat(home): header logo, activity carousels, Rocobloc events`.
