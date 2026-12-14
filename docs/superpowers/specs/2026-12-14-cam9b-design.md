# cam9b — Diseño

Fecha: 2026-12-14 · Autor: Adrià (admin) · Estado: pendiente de aprobación final

## 1. Qué es y por qué

App del **Centre d'Activitats de Muntanya 9 Barris (CAM9B)**, con sede en la **Masia de la Guineueta** (Barcelona).
Instagram: https://www.instagram.com/cam9barris/

Hoy el club se gestiona con una comunidad de WhatsApp (grupos *general* (~70 personas, incluye gente de fuera del club), *interno* (~25 socios que pagan cuota), *senderismo*, *trail run*, *ski*) y un grupo nuevo por cada salida. Problemas:

- Se escribe la info de cada salida dos veces (app/mensaje y grupo).
- La entrada a los grupos de salida se controla a mano (por orden y con límite de plazas).
- No hay control del material del club (qué hay, quién lo tiene, cuándo vuelve).
- Cuotas y federación se controlan fuera.

**Objetivo:** que la app sea la fuente única de verdad del club (eventos, inscripciones, material, encuestas, socios) y que WhatsApp quede como canal de conversación, alimentado desde la app sin duplicar trabajo. Además, una parte pública que sirva para darse a conocer.

### Éxito
- Una salida se crea una sola vez (en la app) y se difunde a WhatsApp con un toque.
- El organizador decide quién va desde la app y solo los aceptados reciben el enlace del grupo de WhatsApp.
- Cualquiera sabe en todo momento qué material hay disponible para unas fechas.
- El admin ve de un vistazo quién ha pagado la cuota y quién está federado.

### No-objetivos
- **Cobrar cuotas por la app** (decisión firme: nada de pasarelas de pago).
- Crear/gestionar grupos de WhatsApp automáticamente (ver §7: la API oficial no lo permite en la práctica).
- Chat propio dentro de la app (WhatsApp sigue siendo el chat).
- Roles de cargos (presidencia, tesorería…) — se dejarán para más adelante, pero el modelo de roles debe permitir añadirlos sin rehacer nada.
- Publicar en App Store / Google Play en esta fase.
- Feed de Instagram embebido (solo enlace).

### Anti-objetivos (sería un fracaso aunque funcione)
- Cualquier coste recurrente obligatorio. **Todo debe funcionar en planes gratuitos** (experiencia previa negativa con Railway pasando a pago).
- Exponer datos personales de socios (teléfono, email, cuotas) a quien no toca.
- Que gestionar una salida en la app sea más pesado que hacerlo en WhatsApp.

## 2. Usuarios y roles

| Rol | Cómo se llega | Qué puede hacer |
|---|---|---|
| **Visitante anónimo** | — | Ver parte pública: info del club, ubicación, calendario de eventos públicos, enlace a Instagram, ver detalle de eventos públicos. |
| **Usuario registrado (no socio)** | Se registra (email+password o Google). Sin aprobación. | Lo anterior + **apuntarse a Salidas Oficiales** + enviar **solicitud de alta como socio** + perfil. |
| **Socio** | Admin aprueba su solicitud de alta | Todo lo privado: calendario completo, crear cualquier tipo de evento, apuntarse a todo, material, encuestas, lista de miembros. |
| **Admin** | Seed: `adria.rebollo@gmail.com` | Todo + aprobar/rechazar altas, gestionar inventario (alta/edición de artículos), ver/marcar cuotas, ver datos de contacto de socios, dar/quitar rol admin, ver material pendiente de devolver. |

Modelo: tabla de roles/permisos extensible (p. ej. `member_roles`) para añadir cargos más adelante.

**Lista de miembros (visible a socios):** nombre, avatar, federado sí/no. **Teléfono y email solo visibles para el admin.** Cuotas solo admin.

## 3. Funcionalidades

### 3.1 Autenticación y perfil
- Registro/login con email + contraseña, **verificación de email**, **reset de contraseña**.
- Login/registro con **Google** (SSO).
- Perfil: avatar (subida de imagen), nombre y apellidos, teléfono, idioma preferido (ca/es), federado sí/no, nº de licencia federativa, fecha de caducidad de la licencia.
- Aviso al usuario cuando la licencia vaya a caducar (p. ej. 30 días antes). *(propuesta)*

### 3.2 Alta como socio
- Formulario: nombre y apellidos, teléfono, federado sí/no, texto libre "¿por qué quieres unirte?".
- El admin recibe notificación, aprueba o rechaza; el usuario recibe email + notificación con el resultado.
- Un usuario rechazado puede volver a solicitarlo. *(propuesta)*

### 3.3 Parte pública
- Orden de la home: portada → **Qui som** (primera sección) → actividades (**Senderisme, Trail run, Escalada, Material**; sin Esquí) → calendario → On som.
- Qué es el club (texto ca/es), ubicación (Masia de la Guineueta, con mapa/enlace a Google Maps), enlace a Instagram, logo.
- Calendario de eventos **públicos** y la página dedicada de cada uno.
- Ubicación: La Masia de la Guineueta, 41.4376132, 2.1693254 ([Google Maps](https://www.google.com/maps/place/La+Masia+de+la+Guineueta/@41.4376132,2.1693254,17z)).
- CTA: registrarse / pedir alta / apuntarse a salida oficial.
- Debe ser indexable y rápida en web (es la cara del club).

### 3.4 Eventos y calendario
Cualquier **socio** puede crear cualquier tipo de evento.

Campos comunes: título, foto de portada (opcional), info general (texto libre), fecha/hora inicio, fecha/hora fin, lugar, visibilidad (pública/privada), creador.

| Tipo | Visibilidad | Quién se apunta | Mecánica |
|---|---|---|---|
| **Reunión** (gestora) | configurable (por defecto privada) | socios | Asistiré / No asistiré. Tras la reunión, el creador (o admin) **sube el acta** (PDF/imagen o texto). |
| **Salida Oficial** | configurable (**por defecto privada**, decisión 2026-12-14: todo evento nuevo empieza privado) | socios; si pública, **cualquier usuario registrado** | Inscripción con aceptación del organizador. |
| **Salida Privada** | **siempre privada** | solo socios | Inscripción con aceptación del organizador. |
| **Evento** (cena, charla…) | configurable | socios (si público: usuarios registrados) | Asistiré / No asistiré. |

Campos extra de salidas: destino, fecha/hora salida y vuelta, punto de encuentro, material necesario, dificultad, **plazas máximas**, **enlace de invitación al grupo de WhatsApp** (opcional, oculto salvo a aceptados), disciplina (senderismo / trail run / ski / otro) *(propuesta, sirve para saber a qué grupo compartir)*.

**Flujo de inscripción a salidas:**
1. Usuario pulsa "Me apunto" → estado **pendiente**, con marca de hora (orden de llegada).
2. El organizador ve la lista ordenada por llegada, con indicación de socio/no socio y federado/no federado, y **acepta o rechaza a cada uno manualmente**.
3. Aceptado → notificación + ve el enlace del grupo de WhatsApp. Rechazado → notificación.
4. Si las plazas están llenas, se puede seguir apuntando (queda pendiente, mostrado como "en espera").
5. Si un aceptado se da de baja → notificación al organizador.
6. El usuario puede darse de baja en cualquier estado.

Calendario: vista mensual + lista de próximos; filtros por tipo.

**Cada evento tiene su página dedicada** con URL propia (`/events/<id>`), que es la que se comparte por WhatsApp. Un evento público se ve sin login; uno privado pide entrar y ser socio. (Petición de Adrià, 2026-12-14.)

### 3.4b Salidas hechas (crónicas)
Sección propia **"Sortides" / "Salidas"** (página `/sortides`, con entrada en el menú) donde se ven **todas las salidas que se han ido haciendo**, de la más reciente a la más antigua, cada una **enlazada a su evento del calendario**. **Cada salida tiene su página dedicada** (`/sortides/<id>`), enlazada desde y hacia la página de su evento. La home muestra solo las 3 últimas con un enlace "Veure totes les sortides".
- Campos: evento (obligatorio, una crónica por evento), descripción libre ("crónica"), enlace a la ruta de **Wikiloc**, **quién fue** (por defecto los aceptados del evento, editable), enlace al **álbum de fotos** (Google Photos, etc.) y unas pocas fotos subidas (máx. ~6, comprimidas).
- La escribe el organizador del evento (o un admin); cualquier asistente podría añadir fotos *(propuesta)*.
- Visibilidad: hereda la del evento. Las crónicas de **salidas oficiales** son públicas y salen en la sección pública Sortides (y las 3 últimas en la home) (sirven para darse a conocer); las de salidas privadas solo las ven socios. Los nombres de asistentes solo se muestran a socios *(propuesta, privacidad)*.
- Datos iniciales (eventos pasados reales):
  - 2026-12-12 · **CAM Vallibierna–Russell** · foto `assets/seed/20261212_vallibierna.jpg`
  - 2026-11-07 · **CAM Pedraforca** · foto `assets/seed/20261107_pedraforca.jpg`
- Se construye en la **fase 2**, junto con los eventos.

### 3.5 Material (inventario)
- Todo el material está en la Masia de la Guineueta.
- Artículo: nombre, categoría, foto, cantidad total (por unidades, no por pieza individual), notas. Solo el admin crea/edita.
- **Reserva sin aprobación**: socio elige artículo(s), cantidad, fecha de recogida y de devolución. Solo se permite si hay unidades libres en ese rango (teniendo en cuenta reservas solapadas y material no devuelto).
- Estados de reserva: **reservada → recogida → devuelta** (y cancelada). Los marca **el propio solicitante**.
- Mientras no esté "devuelta", cuenta como no disponible (aunque pase la fecha).
- Al devolver: campo opcional de incidencias/desperfectos → notifica al admin.
- Retraso: si pasa la fecha de devolución sin marcar, aviso al socio; el admin ve lista de pendientes.
- Notificación de nueva reserva: **solo al admin** *(propuesta)*.
- Solo socios reservan material.

### 3.6 Encuestas (solo socios)
- Las crea cualquier socio. Pregunta, opciones (sí/no o personalizadas), elección única o múltiple, fecha de cierre, anónima o nominal (lo decide el creador).
- Un voto por socio, modificable hasta el cierre. Resultados en directo.
- Notificación a todos los socios al publicarse.

### 3.7 Cuotas y federación (solo admin)
- Solo registro, sin cobro. El admin marca por socio y periodo si ha pagado.
- Periodo: anual por defecto *(propuesta; el builder puede modelarlo como "periodo" genérico)*.
- Vista: tabla de socios con pagado/pendiente del periodo actual y federado sí/no + caducidad de licencia.

### 3.8 Notificaciones
| Disparador | Destinatarios |
|---|---|
| Nuevo evento publicado | Todos los socios (si es Salida Oficial pública: también usuarios registrados) |
| Inscripción a tu salida / baja de aceptado | Organizador |
| Aceptado / rechazado en salida | Usuario |
| Nueva reserva de material / incidencia | Admin |
| Material con devolución vencida | Solicitante |
| Nueva encuesta | Socios |
| Solicitud de alta | Admin |
| Alta aprobada/rechazada | Usuario (push + email) |
| Licencia por caducar | Usuario |

Canales: push nativo en Android; web push en la web instalada (PWA). Los usuarios pueden desactivar categorías en su perfil *(propuesta)*.

### 3.9 Idiomas
Catalán y castellano en toda la app (UI, emails, notificaciones). Idioma por defecto: el del dispositivo/navegador si es ca/es, si no catalán; se puede cambiar en el perfil. El contenido creado por usuarios (eventos, encuestas) no se traduce.

## 4. Enfoques considerados

| | Opción | Pros | Contras |
|---|---|---|---|
| **A (elegida)** | **Expo (React Native + Expo Router, TypeScript) + Supabase** | Un único código para Android, iOS y web. Supabase da Postgres, Auth (email, Google, verificación, reset), Storage, permisos por fila (RLS) y Edge Functions, todo en plan gratis. Relacional encaja con reservas por rango de fechas, inscripciones y cuotas. | Proyecto Supabase gratis se pausa tras 7 días sin actividad (se mitiga con un ping programado). |
| B | Flutter + Firebase | Un código; push muy integrado. | Web de Flutter pesada y poco indexable (mala para la parte pública). Firestore incómodo para disponibilidad por rangos de fechas. |
| C | Web (Next.js) + apps nativas separadas | Web óptima. | Doble trabajo. Descartada. |

Elegida A por decisión del builder (Claude), aceptada tácitamente por Adrià junto con el orden de fases.

## 5. Plataforma, hosting y despliegue (todo gratis)

- **Código:** repositorio en GitHub (cuenta `adrys-code`), nombre `cam9b`. Monorepo con la app Expo y `supabase/` (migraciones, funciones, seed).
- **Backend:** Supabase plan gratuito (500 MB BD, 1 GB storage). Fotos comprimidas en cliente antes de subir.
- **Web:** export estático de Expo Router desplegado en **Cloudflare Pages** (gratis, funciona con repos privados, sin límite de ancho de banda), URL `cam9b.pages.dev` hasta que haya dominio.
- **CI/CD (GitHub Actions):** en cada merge a `main`: lint + tests → aplicar migraciones de Supabase → build web → deploy a Cloudflare Pages. En PRs: lint + tests (+ preview de Cloudflare Pages).
- **Keep-alive:** workflow programado de GitHub Actions que hace una consulta a Supabase cada pocos días para evitar la pausa.
- **Android:** APK instalado a mano. Build gratis (local con `expo prebuild` + Gradle en GitHub Actions, o EAS free tier — decide el builder). Idealmente el workflow de `main` adjunta el APK a una GitHub Release.
- **iOS:** ver §8 (pendiente de decisión).
- **Email transaccional** (verificación, reset, alta aprobada): Supabase sin SMTP propio **solo envía a miembros del equipo del proyecto** y con un límite mínimo por hora, así que **hace falta SMTP propio**. Opción gratis sin dominio: Gmail SMTP con contraseña de aplicación de una cuenta del club (~500 envíos/día). Ver §8.
- **Push:** Expo Push Service (gratis) + Firebase Cloud Messaging (gratis) para Android; Web Push (VAPID) para la PWA.
- **Enlaces a eventos:** cada evento tiene URL pública (`/eventos/<id>` o slug). En Android, App Links (`/.well-known/assetlinks.json` servido desde Cloudflare Pages) para abrir la app si está instalada; si no, abre la web.

## 6. Diseño visual

- Logo: sello circular blanco y negro con piolet y mosquetón cruzados y "CAM 9B" (`/Users/adry/Downloads/logo_cam.png`, copiar a `assets/`).
- Dirección elegida: **opción 3 "Bosc"** del lienzo https://claude.ai/artifact/MqxKPCArLR8NgCKMNpzTti (Space Grotesk + Inter, curvas de nivel en la portada, tarjetas redondeadas, botones tipo píldora). Paleta: pendiente entre las variantes A–E del mismo lienzo.
- Mobile-first; la web pública debe verse bien en escritorio.

## 7. WhatsApp

La API oficial de WhatsApp Business permite crear grupos, pero **máximo 8 participantes**, solo para **Official Business Accounts** (check verde), y no permite añadir participantes (solo enviar enlace de invitación). Los bots no oficiales acaban con el número bloqueado. Por tanto, **sin bot**. En su lugar:

1. El organizador crea el grupo de WhatsApp de la salida (vacío) y copia el enlace de invitación.
2. Crea el evento en la app con toda la info y pega el enlace (queda oculto).
3. Botón **"Compartir a WhatsApp"**: genera un mensaje formateado (título, fechas, destino, enlace público al evento) y abre WhatsApp (share sheet en móvil, `https://wa.me/?text=` en web) para enviarlo al grupo de la comunidad que toque.
4. La gente pulsa el enlace → ve el evento en la app/web → "Me apunto".
5. Aceptados reciben notificación con el enlace del grupo de WhatsApp.
6. Si el evento cambia, el botón genera el mensaje actualizado.

## 8. Decisiones de Adrià (2026-12-14)

- **iOS:** sin cuenta de Apple Developer de momento. Los usuarios de iPhone usan la **web instalada en pantalla de inicio (PWA)** con Web Push (iOS 16.4+). El código se mantiene compatible con iOS nativo para el futuro.
- **Repositorio:** GitHub **público** (`adrys-code/cam9b`), para tener minutos ilimitados de GitHub Actions. Ningún secreto ni dato personal en el repo.
- **Titular de las cuentas** (GitHub, Supabase, Cloudflare, Firebase, cliente OAuth de Google, clave de firma Android): **Adrià**, a título personal. El plan incluye un `docs/RUNBOOK.md` con dónde está cada cuenta/secreto y cómo rotarlo.
- **Baja de socios:** manual por el admin (acción "eliminar miembro" / quitar rol socio). Impagar la cuota **no** quita acceso: solo aparece como pendiente. *(Builder: al quitar el rol, el usuario vuelve a "registrado"; sus inscripciones futuras a salidas privadas se cancelan y sus reservas de material abiertas quedan visibles para el admin.)*
- **Socios actuales (~25):** cada uno se registra y pide el alta; el admin los acepta. Sin importación inicial de datos.
- **Plazas máximas:** aviso, no bloqueo. El organizador puede aceptar por encima del límite. Baja de un aceptado → se notifica al organizador (sin promoción automática).
- **Email transaccional:** Gmail SMTP con contraseña de aplicación (gratis, sin dominio). Cuenta: decisión de Adrià al configurarlo (la suya o una del club). *(Builder: SMTP configurable por variables de entorno para poder cambiar a Resend/Brevo con dominio sin tocar código.)*

## Decisiones del builder (revisables)

- **Vista previa en WhatsApp / SEO por evento:** cada URL pública de evento devuelve etiquetas Open Graph (título, foto, fechas) mediante una **Cloudflare Pages Function** (plan gratis) que consulta Supabase; el resto de la web es export estático.
- Paleta por defecto: variante **A (Bosc)** hasta que Adrià elija otra del lienzo; los colores viven en tokens para cambiarla en un sitio.
- Disciplinas de salida: senderismo, trail run, escalada, esquí, otro (esquí se mantiene como disciplina de evento aunque no aparezca en la home).

## 9. Fases

1. **Base:** proyecto, CI/CD, auth completa, perfil, i18n, roles, solicitud de alta y aprobación, parte pública (info, mapa, Instagram).
2. **Eventos y calendario:** 4 tipos, inscripciones con aceptación, actas, compartir a WhatsApp, enlace de grupo para aceptados, notificaciones push, **crónicas de salidas** (§3.4b) con los 2 eventos pasados reales.
3. **Material:** inventario, reservas por fechas, recogido/devuelto, incidencias, avisos de retraso.
4. **Resto:** encuestas, lista de miembros, cuotas, federación y avisos de caducidad.

Cada fase deja algo usable en producción.

## 10. Lo que queda al builder
- Estructura del monorepo, librerías de UI, formularios, i18n y estado.
- Esquema detallado de BD y políticas RLS (respetando la visibilidad de §2).
- Paleta y estilo visual.
- Build de Android (local vs. EAS) y estrategia de tests.
- Formato exacto del mensaje de WhatsApp.
- Zona horaria: Europe/Madrid.
