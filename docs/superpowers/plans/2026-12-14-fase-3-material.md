# Fase 3 · Material — plan

> Ejecución: subagentes en worktrees (Task 1 primero; 2–4 en paralelo después), revisión final de la rama completa.

**Goal:** inventario del club y reservas por fechas sin dobles reservas, con avisos por email.
**Spec:** `docs/superpowers/specs/2026-12-14-fase-3-material-design.md` (y `2026-12-14-cam9b-design.md` §3.5).
**Stack:** igual que fase 2 (Expo Router static web, Supabase RLS + security definer, pgTAP, Deno edge functions, jest/RNTL, i18n ca/es).

## Global Constraints
- Copiar los patrones de fase 2: `src/events/api.ts` (errores con clave i18n, `raise`), `useLoader`, `Screen`, `SegmentedChoice`, `TextField`, `Button`, `Notice`; funciones SQL `security definer set search_path = ''`; RLS en todas las tablas; columnas explícitas (nada de `select('*')` en tablas con columnas privadas).
- Static export: nada de `Date.now()` en el primer render (usar `useNow()` de `src/lib/useNow.ts`); un único objeto de estilo en `Link` y en el hijo de `<Link asChild>` (lo comprueba `src/lib/__tests__/linkStyles.test.ts`).
- React Compiler: sin `watch` (usar `useWatch`), sin setState en effects.
- i18n: nuevo objeto top-level `"material"` en `ca.json` y `es.json` (mismas claves). No tocar otras claves salvo lo indicado.
- Repo público: sin secretos ni datos de socios.
- Gate: `pnpm lint && pnpm typecheck && pnpm test -- --ci` (en worktrees de agente: `pnpm test -- --ci --no-watchman --testPathIgnorePatterns=/node_modules/`) y `npx supabase db reset && npx supabase test db`.

## Review Focus
1. Dos socios reservan la última unidad a la vez → solo uno lo consigue (bloqueo `for update`).
2. Material recogido y no devuelto tras la fecha → sigue ocupado para reservas futuras.
3. Un socio no puede ver ni tocar reservas de otros; un no socio no ve el inventario.
4. `gear-overdue` llamado varias veces el mismo día → un solo email por reserva.
5. Fechas: recogida en el pasado o devolución antes de recogida → error claro.

---

### Task 1: Base de datos + librería `src/material`

**Files:** `supabase/migrations/20261214000006_material.sql`, `supabase/tests/material.test.sql`, `src/lib/database.types.ts` (regenerado), `src/material/{types,api}.ts`, `src/material/__tests__/api.test.ts`, i18n `material.errors.*`, `material.categories.*`.

**Produces:**
- enums `public.gear_category` = `rope | hardware | protection | snow | camping | other`; `public.gear_status` = `reserved | picked_up | returned | cancelled`.
- `public.gear_items(id uuid pk default gen_random_uuid(), name text not null check (btrim(name) <> ''), category gear_category not null default 'other', photo_path text, total_qty int not null check (total_qty > 0), notes text not null default '', archived boolean not null default false, created_at, updated_at)`.
- `public.gear_reservations(id uuid pk default gen_random_uuid(), item_id uuid not null references gear_items on delete cascade, user_id uuid not null references profiles on delete cascade, qty int not null check (qty > 0), pickup_date date not null, return_date date not null check (return_date >= pickup_date), status gear_status not null default 'reserved', incident text, picked_up_at timestamptz, returned_at timestamptz, notified_reserved_at timestamptz, notified_incident_at timestamptz, last_reminded_at timestamptz, created_at timestamptz default now())`.
- RLS: `gear_items` select `is_member()`; insert/update/delete `is_admin()`. `gear_reservations` select own row or `is_admin()`; **no direct writes** (todo por RPC). Columnas `notified_*`/`last_reminded_at` sin grant de select a anon/authenticated.
- Ocupación (una sola definición SQL, reutilizada): reservas con `status in ('reserved','picked_up')` y `pickup_date <= p_to and greatest(return_date, (now() at time zone 'Europe/Madrid')::date) >= p_from`.
- RPCs (security definer, `authenticated`):
  - `gear_availability(p_from date, p_to date) returns table(item_id uuid, available int)` — miembros; artículos no archivados; `available = total_qty - ocupadas`.
  - `reserve_gear(p_item uuid, p_qty int, p_from date, p_to date) returns uuid` — miembro; `select … for update` del artículo; errores: `'not allowed'`, `'invalid dates'` (to < from o from < hoy Madrid), `'not enough'`, `'archived'`.
  - `pick_up_gear(p_res uuid) returns void` — dueño o admin; solo desde `reserved`.
  - `return_gear(p_res uuid, p_incident text) returns void` — dueño o admin; desde `reserved` o `picked_up`; guarda `incident` (null si vacío) y `returned_at`.
  - `cancel_gear(p_res uuid) returns void` — dueño o admin; solo desde `reserved`.
  - Error de transición: `'invalid state'`; reserva ajena: `'not allowed'`.
- Bucket `gear-photos` público; insert/update/delete solo `is_admin()`.
- `src/material/types.ts`: `GearItem`, `GearReservation`, `GearCategory`, `GearStatus`, `CATEGORIES`.
- `src/material/api.ts`: `GearError` (clave i18n), `listItems(includeArchived?)`, `getAvailability(from: string, to: string): Promise<Record<string, number>>` (fechas `YYYY-MM-DD`), `createItem(input)`, `updateItem(id, patch)`, `archiveItem(id, archived)`, `uploadGearPhoto(userId, uri)`, `gearPhotoUrl(path)`, `reserveGear(itemId, qty, from, to): Promise<string>` (tras éxito: `functions.invoke('notify-gear', {body:{reservationId, kind:'reserved'}})`, fallo de email no rompe), `listMyReservations()` (con nombre del artículo), `listOpenReservations()` (admin: con artículo y nombre del socio, ordenadas por `return_date`), `pickUp(id)`, `returnGear(id, incident)` (si hay incidencia: invoke `notify-gear` kind `'incident'`), `cancelReservation(id)`, `isOverdue(r, today: string): boolean`.
- pgTAP (≥ 15 asserts): no socio no ve artículos; socio reserva; segunda reserva que excede → `not enough`; reservas solapadas suman, no solapadas no; recogida vencida sigue ocupando; transiciones válidas/ inválidas; ajeno → `not allowed`; fechas inválidas; archivado → `archived`; usuario no ve `last_reminded_at`.

### Task 2: Vista de socio `/material`

**Files:** `src/app/material/index.tsx`, `src/material/{ItemCard,ReserveForm,MyReservations}.tsx`, tests `src/material/__tests__/materialPage.test.tsx`, i18n `material.*` (excepto `errors`, `categories`, `admin`, `email`).
**Consumes:** Task 1 API.
- No socio (anon/user): título + texto "El material és per als socis" + botón "Fer-me soci" (`/membership`) o "Entra" (`/login`).
- Socio: selector de fechas recogida/devolución (texto `AAAA-MM-DD`, por defecto vacías → muestra solo inventario); con fechas válidas muestra "N disponibles" por artículo; filtro por categoría (`SegmentedChoice`); cada artículo: foto, nombre, categoría, notas, total; "Reservar" abre `ReserveForm` (cantidad 1..disponible) → `reserveGear` → mensaje de éxito y recarga.
- "Les meves reserves": abiertas primero; por estado: reservada → botones "Recollit" y "Cancel·lar"; recollida → "Retornat" (pide incidencias opcionales en un campo de texto antes de confirmar); vencida resaltada ("Retorn endarrerit").
- Tests: no socio ve la invitación y no llama a `listItems`; socio ve artículos; con fechas muestra disponibles; reservar llama `reserveGear` con los valores; error `not enough` muestra el texto traducido; "Retornat" con incidencia llama `returnGear(id, 'text')`.

### Task 3: Vista de admin `/admin/material`

**Files:** `src/app/admin/material.tsx`, `src/material/{ItemForm,OpenReservations}.tsx`, tests `src/material/__tests__/adminMaterial.test.tsx`, i18n `material.admin.*`, enlace en el menú de admin existente (mirar `src/app/admin/_layout.tsx` y cómo se enlazan `members`/`requests` desde el perfil).
**Consumes:** Task 1 API.
- Protegida como las otras páginas de admin.
- Lista de artículos (incluye archivados, marcados) con "Editar" y "Arxivar/Recuperar"; "+ Nou article" → `ItemForm` (nombre, categoría, cantidad, notas, foto con picker como en sortides) → `createItem`/`updateItem`.
- "Reserves obertes": tabla/lista con artículo, socio, cantidad, fechas, estado; vencidas arriba y resaltadas; el admin puede marcar recollit/retornat/cancel·lar igual que el socio.
- Tests: crear artículo llama `createItem` con los valores; validación (nombre vacío, cantidad 0); archivar; vencida aparece primera y marcada.

### Task 4: Avisos por email

**Files:** `supabase/functions/notify-gear/index.ts`, `supabase/functions/gear-overdue/index.ts`, `supabase/functions/_shared/gearEmail.ts` + `__tests__/gearEmail.test.ts`, `.github/workflows/deploy.yml` (desplegar ambas; `gear-overdue` con `--no-verify-jwt`), `.github/workflows/keepalive.yml` (job diario que llama `gear-overdue`; cambiar cron a diario `0 7 * * *` y mantener el ping), `supabase/config.jsonc` (`[functions.gear-overdue] verify_jwt = false` si aplica), `docs/RUNBOOK.md`.
**Consumes:** tablas de Task 1; `_shared/mailer.ts`, `_shared/emailLayout.ts` (como `eventEmail.ts`).
- `buildGearEmail(kind: 'reserved' | 'incident' | 'overdue', lang, data)` → `{subject, text, html}` en ca/es, con `renderEmail`.
- `notify-gear`: requiere JWT; `{reservationId, kind}`; el llamante debe ser el dueño de la reserva; `reserved` solo si `notified_reserved_at is null` (y lo marca); `incident` solo si `incident` no vacío y `notified_incident_at is null`; destinatarios: todos los admins.
- `gear-overdue`: sin JWT; selecciona `status in ('reserved','picked_up') and return_date < hoy Madrid and (last_reminded_at is null or last_reminded_at < now() - interval '20 hours')`; email al socio; marca `last_reminded_at`. Responde `{sent: n}`.
- Tests de builders (asuntos, enlaces a `/material`, escape HTML del nombre del artículo / incidencia).

### Task 5 (controlador): integración
- Tarjeta "Material" de la home → enlace a `/material`; "+ Crear" no cambia.
- Merge de ramas (deep-merge i18n), gate completo + pgTAP, revisión final de la rama, prueba E2E en Chrome (crear artículo como admin, reservar como socio, recoger, devolver con incidencia), PR.
