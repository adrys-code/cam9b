# cam9b · Runbook

Todas las cuentas están a nombre de **Adrià** (titular) hasta la migración a la cuenta del club: ver `docs/MIGRATION.md`. Ningún secreto vive en el repo, que es público.

## Mapa de servicios

| Servicio | Para qué | Plan | Dónde se gestiona |
|---|---|---|---|
| GitHub `adrys-code/cam9b` | Código, CI/CD, releases del APK | Free, repo público (Actions ilimitado) | github.com → Settings → Secrets and variables → Actions |
| Supabase | BD, login, fotos, Edge Functions | Free (se pausa tras 7 días sin uso; lo evita `keepalive.yml`) | supabase.com/dashboard |
| Cloudflare Pages `cam9b` | Web en `https://cam9b.pages.dev` | Free | dash.cloudflare.com → Workers & Pages |
| Google Cloud (OAuth) | "Continuar con Google" | Gratis | console.cloud.google.com → APIs & Services → Credentials |
| Gmail (SMTP) | Emails de verificación, contraseña y altas | Gratis (~500/día) | myaccount.google.com → Seguridad → Contraseñas de aplicación |
| Firebase (FCM) | Notificaciones push de la app Android | Gratis (Spark; FCM no tiene coste ni límite práctico) | console.firebase.google.com |

## Secretos de GitHub Actions

| Secreto | De dónde sale |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens |
| `SUPABASE_PROJECT_REF` | Dashboard del proyecto → Project Settings → General → Reference ID |
| `SUPABASE_DB_PASSWORD` | La contraseña de BD elegida al crear el proyecto |
| `EXPO_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → `anon` / publishable key (es pública por diseño; la seguridad la dan las políticas RLS) |
| `EXPO_PUBLIC_GOOGLE_MAPS_KEY` | Opcional. Google Cloud → APIs & Services → Credentials → API key con solo *Maps JavaScript API* habilitada y restringida por *HTTP referrer* a `https://cam9b.pages.dev/*` y `http://localhost:*/*` (va en el bundle, es pública por diseño). Sin ella los mapas interactivos (selector de punto, track GPX) usan Leaflet + OpenStreetMap |
| `GOOGLE_MAPS_ANDROID_KEY` | Opcional. API key con solo *Maps SDK for Android*, restringida a la app Android (ver «Mapas en la app Android»). `android-release.yml` la pasa a `app.config.js`, que la escribe en el `AndroidManifest`. Sin ella el APK compila igual pero los mapas quedan ocultos en la app (el SDK de Google cierra la app si no hay clave) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → plantilla "Edit Cloudflare Workers" (o permiso *Cloudflare Pages: Edit*) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages → panel derecho "Account ID" |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` | `scripts/create-android-keystore.sh` (una sola vez) |
| `GOOGLE_SERVICES_JSON_B64` | Opcional. `google-services.json` de Firebase en base64 (ver «Notificaciones push»). Sin él el APK se compila igual, pero sin push |

## Mapas en la app Android (una vez)

La app dibuja los mapas (mapa «On hem estat», track GPX, selector de punto, mapas de lugar) con `react-native-maps` y Google Maps. El *Maps SDK for Android* es gratis y sin límite de cargas de mapa en apps nativas; Google puede pedir una cuenta de facturación vinculada al proyecto aunque no cobre nada (pon una alerta de presupuesto de 1 € si quieres estar tranquilo).

1. **SHA-1 del keystore de subida** (el que firma el APK en CI). En tu Mac, con la contraseña de `ANDROID_KEYSTORE_PASSWORD`:
   ```bash
   keytool -list -v -keystore ~/.cam9b/cam9b-upload.jks -alias cam9b
   ```
   Copia la línea `SHA1:` (formato `AA:BB:...`). Para probar en local con `npx expo run:android` (firma debug), añade también el SHA-1 de `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`.
2. **Google Cloud** (el mismo proyecto que la clave web sirve): console.cloud.google.com → *APIs & Services → Library* → **Maps SDK for Android** → *Enable*.
3. *APIs & Services → Credentials → Create credentials → API key*. En la clave:
   - *Application restrictions* → **Android apps** → *Add*: package name `cat.cam9b.app` (el `android.package` de `app.json`) + el SHA-1 del paso 1 (y el de debug si lo quieres).
   - *API restrictions* → *Restrict key* → solo **Maps SDK for Android**.
   - Es una clave distinta de `EXPO_PUBLIC_GOOGLE_MAPS_KEY` (la web va restringida por *HTTP referrer*).
4. **GitHub** → Settings → Secrets and variables → Actions → *New repository secret*: nombre `GOOGLE_MAPS_ANDROID_KEY`, valor la clave. Nunca en el repo ni en `app.json`.
5. Publica una versión nueva (`git tag vX.Y.Z && git push origin vX.Y.Z`): el APK nuevo ya trae los mapas. Si el mapa sale gris con el logo de Google, la clave no coincide (paquete o SHA-1): revísalos en la restricción.

En local: `GOOGLE_MAPS_ANDROID_KEY=... npx expo run:android`. Comprobar el cableado sin compilar: `GOOGLE_MAPS_ANDROID_KEY=x npx expo config --type prebuild | grep -A2 react-native-maps`.

## Configuración de Supabase (una vez)

1. **Auth → URL Configuration:** Site URL `https://cam9b.pages.dev`; Redirect URLs: `https://cam9b.pages.dev/auth/callback`, `https://cam9b.pages.dev/**`, `cam9b://auth/callback`, `cam9b://auth/callback**`, `http://localhost:8081/auth/callback`.
2. **Auth → Providers → Email:** "Confirm email" activado.
3. **Auth → Providers → Google:** Client ID y Secret del cliente OAuth "Web application" de Google. En Google, *Authorized redirect URI*: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`.
4. **Auth → SMTP Settings:** host `smtp.gmail.com`, puerto `465`, usuario = la cuenta de Gmail, contraseña = contraseña de aplicación, remitente "CAM 9B".
5. **Auth → Email Templates:** pegar el contenido de `supabase/templates/confirm.html` en "Confirm signup" y el de `supabase/templates/recovery.html` en "Reset password" (asuntos: los de `supabase/config.jsonc`). Son enlaces `token_hash` que verifica `/auth/callback`: funcionan aunque el correo se abra en otro dispositivo, y desde la app Android también abren la web. El logo de las plantillas (y de los emails de las Edge Functions) es `https://cam9b.pages.dev/email/logo.png`, servido desde `public/email/`: tiene que estar desplegado en Cloudflare Pages. **Cada vez que cambien las plantillas** hay que volver a subirlas: el proyecto de producción se configuró por API, así que basta con `PATCH /v1/projects/<ref>/config/auth` con `mailer_templates_confirmation_content` / `mailer_templates_recovery_content`:
   ```bash
   jq -n --rawfile c supabase/templates/confirm.html --rawfile r supabase/templates/recovery.html \
     '{mailer_templates_confirmation_content: $c, mailer_templates_recovery_content: $r}' |
   curl -X PATCH "https://api.supabase.com/v1/projects/<PROJECT_REF>/config/auth" \
     -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" --data @-
   ```
6. **Edge Functions → Secrets:** `SITE_URL=https://cam9b.pages.dev`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM="CAM 9B <cuenta@gmail.com>"`. (Las Edge Functions bloquean los puertos 25 y 587: usar 465.) Opcional: `FCM_SERVICE_ACCOUNT` (JSON de la cuenta de servicio de Firebase, ver «Notificaciones push»); sin él no se envían push y los emails siguen igual.

## Despliegue

- **Web + BD:** automático en cada merge a `main` (`.github/workflows/deploy.yml`): tests → `supabase db push` + deploy de funciones → export web → Cloudflare Pages.
- **Páginas con id (`/events/<id>`, `/sortides/<id>`, y sus `/edit`; `/admin/members/<id>`):** el export estático genera una sola página por ruta (`events/[id].html`); `public/_redirects` le dice a Cloudflare que sirva esa página para cualquier id (reescritura 200). `pnpm export:web` falla si se añade una ruta dinámica nueva sin su regla. Las rutas estáticas del mismo nivel (`/events/new`) van **antes** en `_redirects`, porque Cloudflare aplica las reglas aunque exista el fichero.
- **Edge Functions:** todas usan los mismos secretos SMTP y `SITE_URL`.
  - `notify-membership` (solicitudes de socio). La asistencia a eventos se gestiona en WhatsApp: ya no hay inscripciones ni avisos de asistencia (la función `notify-event` se retiró; si sigue desplegada, borrarla con `supabase functions delete notify-event`). Las tablas `event_participants` / `event_notices`, sus funciones y `events.max_places` se borraron (migración `20261231000006_remove_attendance.sql`). El enlace del grupo de WhatsApp (`event_links`) solo lo leen quienes permite `public.can_read_event_link` (ahora organizador y admins); para cambiarlo basta con editar esa función.
  - `notify-gear` (fase 3, requiere JWT): la app la llama tras reservar (`kind: 'reserved'`) y tras devolver con incidencia (`kind: 'incident'`); email a todos los admins, en su idioma. Solo el dueño de la reserva puede llamarla (si no, 403) y cada aviso sale una sola vez (`notified_reserved_at` / `notified_incident_at`, marcados de forma atómica antes de enviar). Responde `{sent: n}` o `{skipped: true}`.
  - `notify-new-event` (requiere JWT): la app la llama tras crear un evento (`{eventId}`). Solo push, sin email: «Nova sortida/Nou esdeveniment/Nova reunió: <títol>» con la fecha (hora de Madrid), en el idioma de cada destinatario, y abre `/events/<id>`. Solo el creador o un admin (si no, 403); solo eventos futuros; cada evento se anuncia una sola vez (`events.announced_at`, marcado de forma atómica; solo el servidor lo escribe). Destinatarios: nunca el creador; reuniones y eventos no públicos solo a socios (`member`/`admin`); sortidas y eventos públicos a todos los perfiles con push activado. Editar un evento no avisa.
  - `gear-overdue` (fase 3, **pública**, desplegada con `--no-verify-jwt`): recuerda al socio que devuelva el material con la fecha de devolución pasada (fecha de Madrid) y aún en `reserved`/`picked_up`. La llama a diario (07:00 UTC) el job `gear-overdue` de `keepalive.yml`, con la URL y la anon key que ya usa el ping. Es pública a propósito, sin secreto nuevo: aunque cualquiera la llame, solo envía a cada socio sobre **sus propias** reservas realmente vencidas y como mucho una vez cada 20 h por reserva (`last_reminded_at`, marcado de forma atómica antes de enviar), así que llamarla más veces no manda más correos. Responde `{sent: n}`.
  - `fee-checkout` (con el JWT del socio) y `stripe-webhook` (**pública**, desplegada con `--no-verify-jwt`; Stripe firma cada petición): pago online de la quota de soci con Stripe Checkout. Apagadas (503, sin botón en el perfil) mientras no existan los secretos `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`. Configuración, cambio de cuenta de Stripe y pruebas: [docs/STRIPE.md](STRIPE.md).
  - `calendar-feed` (**pública**, desplegada con `--no-verify-jwt`): el calendario del club en formato iCalendar (`GET /functions/v1/calendar-feed`), al que se suscriben Google Calendar («Afegeix per URL»), Apple Calendar (`webcal://`) y otros desde `/calendari`. Las apps de calendario no mandan cabecera de autenticación, por eso es pública. Solo muestra lo que anon ya puede leer en la web: consulta con la anon key (RLS: solo eventos públicos), filtra `is_public` y solo selecciona columnas públicas (nada de organizador, actas, WhatsApp ni participantes). Eventos públicos del último año y todos los futuros (máx. 500). Usa `SITE_URL` para el enlace a cada evento.
  - `calendar-feed-members` (**pública**, desplegada con `--no-verify-jwt`): el calendario personal de cada socio, detrás de `/calendari-socis.ics?k=<token>` en la web (Pages Function `functions/calendari-socis.ics.ts`, que pasa el token en la cabecera `x-calendar-token`). El token (64 hex, 256 bits) está en `public.calendar_tokens`, que nadie puede leer por la API; cada socio/admin obtiene el suyo con `my_calendar_token()` (lo crea la primera vez; no se puede regenerar, decisión del club). En cada petición `calendar_feed()` (solo `service_role`) mira el rol del perfil del token: socio/admin → todos los eventos de la misma ventana que el feed público («CAM 9B · Socis»: públicos, salidas privadas, actividades de socios y reuniones); si ya no es socio, el perfil no existe o el token no es válido → solo los públicos («CAM 9B · Activitats»), siempre 200 y las mismas cabeceras. Mismas columnas que el feed público (nada de actas, organizador, participantes ni WhatsApp). `Cache-Control: private` para que Cloudflare no sirva el calendario de un socio a otro. Para cortar el acceso de alguien basta con quitarle el rol de socio.
- **Fotos de material:** `gear_items.photo_path` acepta una ruta de `gear-photos` (subida desde la app), una URL absoluta o una ruta del sitio. Las fotos genéricas del catálogo del club están en `public/gear/<slug>.jpg` (se sirven en `/gear/<slug>.jpg`, 800×600); su origen, autor y licencia (Wikimedia Commons / Flickr, CC) están en `public/gear/ATTRIBUTION.md`, que hay que mantener al añadir o cambiar una.
- **Storage (fase 2):** `event-covers` y `report-photos` son públicos (portadas y fotos de crónicas); `minutes` (actas) es privado, solo socios. Cada usuario sube solo bajo su carpeta `<user id>/`.
- **Android:** `git tag v0.1.0 && git push origin v0.1.0` → `android-release.yml` compila el APK firmado y crea la release en GitHub con el `.apk` adjunto. Solo para `arm64-v8a` (todos los móviles Android actuales; no sirve para emuladores x86), ~6–10 min. Si la release ya existe (creada a mano), el APK se adjunta a ella.
- **Instalar el APK:** abrir el enlace de la release en el móvil → descargar `cam9b-vX.Y.Z.apk` → permitir "instalar apps desconocidas" para el navegador → instalar. Las versiones nuevas se instalan encima sin perder la sesión (misma firma).
- **iPhone:** abrir `https://cam9b.pages.dev` en Safari → Compartir → "Añadir a pantalla de inicio".

## Notificaciones push (Android)

La app Android recibe como notificación push lo mismo que ya llega por email (mismo texto que el asunto, en el idioma del destinatario): solicitudes de socio y su resolución (`notify-membership`), reservas e incidencias de material para los admins (`notify-gear`) y el recordatorio de material vencido (`gear-overdue`). Al tocarla se abre la página correspondiente (`/events/<id>`, `/admin/material`, `/material`, `/admin/requests`...). El email no cambia.

Cómo funciona, sin EAS ni cuenta de Expo y gratis:

- **App:** tras iniciar sesión en Android pide permiso de notificaciones (Android 13+), crea el canal `default`, obtiene el token FCM nativo (`getDevicePushTokenAsync`) y lo guarda con la RPC `register_push_token` en `push_tokens` (RLS: cada usuario solo ve y borra los suyos; nadie más los lee, ni los admins). Al cerrar sesión lo borra (`unregister_push_token`). En la web no hace nada.
- **Desactivar:** en *El meu perfil* (solo en la app), interruptor «Notificacions al mòbil» → `profiles.push_enabled`. Los emails siguen llegando.
- **Servidor:** `supabase/functions/_shared/push.ts` firma un JWT con la cuenta de servicio, lo cambia por un token OAuth (`firebase.messaging`) y envía con FCM HTTP v1. Los tokens que FCM da por muertos (`UNREGISTERED`, token inválido) se borran. Sin el secreto `FCM_SERVICE_ACCOUNT` no envía push y no falla nada.

### Configurar Firebase (una vez)

1. console.firebase.google.com → *Add project* (p. ej. `cam9b`; Google Analytics no hace falta). Plan Spark (gratis).
2. *Project settings → General → Your apps → Add app → Android*, package name **`cat.cam9b.app`**. Descarga `google-services.json` (no lo subas al repo: está en `.gitignore`).
3. Secreto de GitHub con ese fichero:
   ```bash
   base64 -i google-services.json | tr -d '\n' | gh secret set GOOGLE_SERVICES_JSON_B64 -R adrys-code/cam9b
   ```
   `android-release.yml` lo descodifica a `google-services.json` antes del `prebuild` y `app.config.js` lo añade como `android.googleServicesFile` solo si existe.
4. *Project settings → Service accounts → Generate new private key* (Firebase Admin SDK) → descarga el JSON. Es una clave privada: guárdala en el gestor de contraseñas y bórrala del disco después.
5. Secreto de Supabase con ese JSON (desde la raíz del repo):
   ```bash
   npx supabase secrets set --project-ref <PROJECT_REF> FCM_SERVICE_ACCOUNT="$(cat cuenta-de-servicio.json)"
   ```
   La API *Firebase Cloud Messaging API (V1)* viene activada en proyectos nuevos; si FCM responde 403, actívala en *Project settings → Cloud Messaging*.

### Orden de despliegue

1. **Migración** (`push_tokens`, `profiles.push_enabled`, RPCs) y 2. **funciones**: las hace `deploy.yml` al fusionar en `main` (`supabase db push` y luego `functions deploy`). Las funciones nuevas leen `push_tokens`, así que la migración va antes; sin `FCM_SERVICE_ACCOUNT` simplemente no envían push.
3. **APK:** con `GOOGLE_SERVICES_JSON_B64` ya puesto, `git tag vX.Y.Z && git push origin vX.Y.Z`. Un APK compilado sin ese secreto funciona, pero no recibe push (no puede obtener token).

### Probar

En el móvil con el APK nuevo: iniciar sesión → aceptar el permiso → desde otra cuenta, crear un evento (`notify-new-event`) o, como admin, recibir una solicitud de socio: llega la notificación; al tocarla abre la página. Para ver los tokens: `select user_id, platform, last_seen_at from push_tokens` (SQL editor, como `postgres`). En local, sin `FCM_SERVICE_ACCOUNT`, las funciones no envían push; para probar contra FCM real, añade `FCM_SERVICE_ACCOUNT` a `supabase/functions/.env` y usa `--env-file`.

## Rotación y recuperación

| Qué | Cómo |
|---|---|
| Contraseña de Gmail de aplicación | Revocar en Google, crear otra, actualizar en Supabase SMTP y en `SMTP_PASS`. |
| Clave de la cuenta de servicio de Firebase (push) | Firebase → Service accounts → nueva clave → `supabase secrets set FCM_SERVICE_ACCOUNT=...` → borrar la vieja en Google Cloud → IAM → Service accounts → Keys. |
| Token de Cloudflare / Supabase | Crear uno nuevo, actualizar el secreto de GitHub, revocar el viejo. |
| Keystore de Android | **No se puede rotar sin que todos reinstalen.** Copia en `~/.cam9b/cam9b-upload.jks` + guarda la contraseña en tu gestor de contraseñas. Haz una copia en un sitio seguro (p. ej. gestor de contraseñas con adjuntos). |
| Proyecto Supabase pausado | Dashboard → "Restore project". Revisa que `keepalive.yml` esté en verde. |

## Desarrollo local

```bash
pnpm install
pnpm supabase start          # Docker; imprime URL y claves locales
cp .env.example .env.local   # pega la anon key local
pnpm web                     # http://localhost:8081
pnpm test && pnpm db:test    # tests de app y de BD (pgTAP)
```

Los emails locales se ven en Mailpit: http://127.0.0.1:54324

### Edge Functions en local

```bash
npx supabase functions serve --no-verify-jwt   # sirve todas las funciones en http://127.0.0.1:54321/functions/v1/
# avisos de material (necesita el access_token de un socio dueño de la reserva):
curl -X POST http://127.0.0.1:54321/functions/v1/notify-gear \
  -H "Authorization: Bearer <access_token>" -H "Content-Type: application/json" \
  -d '{"reservationId":"<id>","kind":"reserved"}'
# recordatorio de vencidas (sin token):
curl -X POST http://127.0.0.1:54321/functions/v1/gear-overdue -d '{}'
```

En local no hay `SMTP_HOST`, así que las funciones no envían nada: escriben `SMTP not configured, would send` con destinatario y asunto en el log de `functions serve`. Mailpit (http://127.0.0.1:54324) solo recoge los emails de Auth (verificación, contraseña). Para probar un envío real en local, crea `supabase/functions/.env` (no se sube a git) con los `SMTP_*` y pasa `--env-file supabase/functions/.env`. Para repetir `gear-overdue` sobre la misma reserva, pon `last_reminded_at` a `null` en la BD local.
