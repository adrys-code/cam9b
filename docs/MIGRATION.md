# cam9b · Migración a la cuenta del club

**Objetivo:** que todo (código, datos, web, app, claves) esté a nombre del CAM 9B y no de una persona,
**antes** de repartir la app a los socios o publicarla en Google Play. Decidido el 2026-12-15.

Ningún secreto va en este documento: el repo es público. Las claves se guardan en el gestor de
contraseñas del club y en los secretos de GitHub / Supabase.

## Modelo de cuentas

| Pieza | Qué es | Para qué |
|---|---|---|
| **Gmail del club** (p. ej. `cam9barris@gmail.com`) | Identidad dueña de todo | Iniciar sesión en Google Cloud, Firebase, Supabase, Cloudflare y GitHub; enviar los emails de avisos (SMTP) |
| **Dominio** (opcional, más adelante, p. ej. `cam9b.cat`) | Dirección pública | Web en `https://cam9b.cat` y contacto `hola@cam9b.cat`, reenviado al Gmail con Cloudflare Email Routing (gratis) |
| **Gestor de contraseñas del club** (p. ej. Bitwarden Organizations, gratis para 2 usuarios) | Caja fuerte compartida | Contraseña del Gmail, códigos de recuperación 2FA, contraseña y copia del keystore, contraseña de la BD |

Por qué el dueño es un Gmail y no `hola@dominio`: un Gmail no caduca ni depende de pagar un dominio. Si
el dominio no se renueva, el club no pierde el acceso a nada. Una dirección del dominio como cuenta
de Google necesitaría Google Workspace (de pago).

Reglas del Gmail del club:
- Verificación en dos pasos activada, con **dos** métodos (app de autenticación + códigos de
  recuperación guardados en el gestor).
- Teléfono y email de recuperación de alguien de la junta, no de una sola persona.
- Al menos **dos** personas de la junta con acceso al gestor de contraseñas.

## Orden

Cada paso deja el servicio funcionando. Hasta el paso 5, el titular actual mantiene el acceso.

1. Preparar la cuenta del club y el gestor de contraseñas.
2. Keystore nuevo de Android (solo mientras nadie más tenga la app instalada).
3. Añadir al club como copropietario en cada servicio.
4. Transferir la propiedad de cada servicio.
5. Quitar al titular personal (puede quedar como colaborador).
6. (Opcional) Dominio y email del dominio.
7. (Opcional) Google Play.

## 1 · Cuenta del club

- [ ] Crear (o recuperar) el Gmail del club y activar la verificación en dos pasos.
- [ ] Crear la organización en el gestor de contraseñas e invitar a la junta.
- [ ] Guardar en el gestor: contraseña del Gmail + códigos de recuperación.

## 2 · Keystore de Android (antes de repartir la app)

El APK tiene que firmarse siempre con el mismo keystore: si se pierde, todos los socios tienen que
desinstalar y reinstalar la app. La contraseña del keystore actual solo existe como secreto de
GitHub (no se puede leer), así que se crea uno nuevo, a nombre del club, mientras solo lo usa el
equipo que prueba.

- [ ] Mover el actual: `mv ~/.cam9b/cam9b-upload.jks ~/.cam9b/cam9b-upload.old.jks`.
- [ ] Crear el nuevo con `scripts/create-android-keystore.sh` (pide la contraseña y la sube a
      `ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD`). Si el repo ya se ha movido (paso 4),
      cambiar antes `--repo` en el script.
- [ ] Guardar en el gestor del club: el archivo `.jks` (adjunto) y su contraseña.
- [ ] Sacar el SHA-1 nuevo (sin contraseña, desde un APK firmado):
      `keytool -printcert -jarfile cam9b-vX.Y.Z.apk` o
      `apksigner verify --print-certs cam9b-vX.Y.Z.apk`.
- [ ] Poner ese SHA-1 en la clave de mapas de Android y en la app Android de Firebase (paso 3).
- [ ] Publicar una versión nueva; quien la tenga instalada debe **desinstalar** la vieja antes.
- [ ] Borrar `~/.cam9b/cam9b-upload.old.jks`.

## 3 · Añadir al club como copropietario

| Servicio | Cómo |
|---|---|
| **GitHub** | Crear la organización gratuita `cam9b` con el Gmail del club (github.com → New organization). El titular actual, miembro *Owner* |
| **Supabase** | supabase.com con el Gmail del club → crear la organización «CAM 9B». Invitar al titular actual como *Owner* |
| **Cloudflare** | dash.cloudflare.com con el Gmail del club → crear la cuenta. Invitar al titular actual como *Administrator* |
| **Google Cloud** (proyecto de los mapas web y del login con Google) | IAM → *Grant access* → el Gmail del club con rol **Owner** |
| **Firebase** (`cam9b-52605`) | Configuración del proyecto → Usuarios y permisos → añadir el Gmail del club como **Propietario** (es el mismo IAM de Google Cloud) |

## 4 · Transferir la propiedad

### GitHub
- [ ] Repo → Settings → *Transfer ownership* → organización `cam9b`. GitHub redirige las URLs
      antiguas, pero hay que actualizar referencias.
- [ ] Revisar que los secretos de Actions siguen ahí (se mueven con el repo); si no, recrearlos
      según la tabla de `docs/RUNBOOK.md`.
- [ ] Sustituir `adrys-code/cam9b` por `cam9b/cam9b` en `scripts/create-android-keystore.sh`,
      `docs/RUNBOOK.md`, este documento y cualquier enlace.
- [ ] Comprobar que `deploy.yml`, `ci.yml` y `android-release.yml` pasan en el repo nuevo.

### Supabase
- [ ] Proyecto → Settings → General → *Transfer project* → organización «CAM 9B». La BD, los
      usuarios, el Storage, las funciones y sus secretos no se mueven: no hay corte.
- [ ] Crear un **access token nuevo** desde la cuenta del club y cambiar `SUPABASE_ACCESS_TOKEN` en
      GitHub; revocar el del titular.
- [ ] Cambiar la contraseña de la BD (Settings → Database), actualizar `SUPABASE_DB_PASSWORD` y
      guardarla en el gestor.

### Cloudflare
Pages no se transfiere entre cuentas: se recrea.
- [ ] En la cuenta del club: Workers & Pages → crear el proyecto `cam9b` (subida directa, como hace
      `deploy.yml`).
- [ ] Nuevo API token (plantilla *Edit Cloudflare Workers*) → `CLOUDFLARE_API_TOKEN`; nuevo
      `CLOUDFLARE_ACCOUNT_ID`.
- [ ] Desplegar (push a main o re-ejecutar `deploy.yml`).
- [ ] **Si no hay dominio**, la URL `cam9b.pages.dev` pertenece a la cuenta vieja: el proyecto nuevo
      tendrá otro nombre `*.pages.dev` si `cam9b` ya está cogido, así que conviene borrar el
      proyecto viejo **antes** de crear el nuevo, o hacer este paso a la vez que el dominio (paso 6).
- [ ] Borrar el proyecto de la cuenta vieja y revocar su token.

### Google Cloud y Firebase
Los proyectos no cambian: basta con que el club sea *Owner* y quitar al titular (paso 5).
- [ ] Si alguna API pide cuenta de facturación (Maps), crear una a nombre del club y vincularla;
      poner una alerta de presupuesto de 1 €.
- [ ] Rotar la clave de la cuenta de servicio de Firebase (ver «Rotación» en `docs/RUNBOOK.md`) y
      borrar las antiguas en IAM → Service accounts → Keys.
- [ ] Revisar la pantalla de consentimiento de OAuth: email de soporte y de desarrollador = Gmail
      del club.

### Emails de avisos (Gmail SMTP)
- [ ] En el Gmail del club: Seguridad → Contraseñas de aplicación → crear una.
- [ ] Supabase → Auth → SMTP Settings: usuario y contraseña nuevos.
- [ ] Secretos de Edge Functions: `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM="CAM 9B <gmail-del-club>"`.
- [ ] Enviar una prueba (registro nuevo o «he olvidado la contraseña») y revocar la contraseña de
      aplicación del titular.

## 5 · Quitar al titular personal

- [ ] GitHub: el titular pasa a *Member* (o colaborador del repo).
- [ ] Supabase / Cloudflare: el titular pasa a *Developer* o *Member*, o se elimina.
- [ ] Google Cloud / Firebase: quitar el rol *Owner* del titular (puede quedar *Editor*).
- [ ] Borrar del Mac del titular: `~/.cam9b`, `.env.local` con claves de producción y sesiones de CLI
      (`gh auth logout`, `npx supabase logout`) si ya no debe tener acceso.
- [ ] Actualizar la primera línea de `docs/RUNBOOK.md` («Todas las cuentas están a nombre de…»).

## 6 · (Opcional) Dominio

- [ ] Comprarlo en Cloudflare Registrar (precio de coste, ~10 €/año un `.com`; un `.cat` puede ir
      por otro registrador y apuntar los DNS a Cloudflare).
- [ ] Pages → Custom domains → `cam9b.cat` y `www.cam9b.cat`.
- [ ] Email Routing → `hola@cam9b.cat` (y las que hagan falta) → reenviar al Gmail del club.
- [ ] Gmail → Configuración → Cuentas → *Enviar como* `hola@cam9b.cat`, para responder desde esa
      dirección.
- [ ] Cambiar `https://cam9b.pages.dev` por el dominio en: `EXPO_PUBLIC_SITE_URL` (`deploy.yml`,
      `android-release.yml`), el secreto `SITE_URL` de Supabase, Auth → URL Configuration (Site URL y
      Redirect URLs), la restricción por *HTTP referrer* de la clave de mapas web, las plantillas de
      email (logo) y `docs/RUNBOOK.md`.
- [ ] Publicar un APK nuevo (la app lleva el dominio dentro para las fotos y los enlaces).

## 7 · (Opcional) Google Play

- [ ] Cuenta de desarrollador con el Gmail del club (25 $ una sola vez). Para una asociación, cuenta
      de tipo **organización**: pide datos del club (NIF de la asociación) y verificación.
- [ ] Activar *Play App Signing* y subir con el keystore del paso 2 como clave de subida.
- [ ] Añadir el SHA-1 de la clave de firma de Play a la clave de mapas de Android y a Firebase.

## Inventario de secretos (solo nombres)

| Dónde | Secretos |
|---|---|
| GitHub Actions | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_GOOGLE_MAPS_KEY`, `GOOGLE_MAPS_ANDROID_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `GOOGLE_SERVICES_JSON_B64` |
| Supabase · Edge Functions | `SITE_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `FCM_SERVICE_ACCOUNT` (los `SUPABASE_*` los pone Supabase) |
| Supabase · Auth | SMTP (usuario y contraseña), proveedor Google (Client ID y Secret) |
| Gestor del club | Gmail del club + 2FA, keystore `.jks` + contraseña, contraseña de la BD |
