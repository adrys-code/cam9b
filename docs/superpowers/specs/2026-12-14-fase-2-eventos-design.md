# Fase 2 · Eventos, calendario y Sortides — diseño

Amplía el spec general (`2026-12-14-cam9b-design.md`, §3.4, §3.4b y §7), que sigue siendo la autoridad. Aprobado por Adrià el 2026-12-14 ("tira todo palante").

## Por qué
El club organiza salidas y reuniones por WhatsApp y todo se repite. La app tiene que ser el sitio donde se publica cada evento (con su URL propia para compartir), la gente se apunta y el organizador acepta. Además, las salidas hechas tienen que verse en público (Sortides) para dar a conocer el club.

## Alcance
- Calendario (lista de próximos + vista mensual, filtro por tipo) en `/calendari`.
- Página propia por evento `/events/<id>`; crear/editar en `/events/new` y `/events/<id>/edit` (solo socios).
- 4 tipos (Reunió, Sortida oficial, Sortida privada, Esdeveniment) con las reglas de §3.4.
- Salidas: "M'hi apunto" → pendiente (orden de llegada) → el organizador acepta/rechaza. Plazas = aviso, no bloqueo. Enlace al grupo de WhatsApp visible solo para aceptados, organizador y admin.
- Reuniones y eventos: Hi aniré / No hi aniré. Reunión: el organizador sube el acta (texto o archivo).
- Botón "Compartir a WhatsApp" con mensaje formateado y enlace al evento.
- Sortides: `/sortides` (todas, de la más reciente a la más antigua), `/sortides/<id>`, editar crónica; home con las 3 últimas.
- Datos iniciales: Vallibierna–Russell (2026-12-12) y Pedraforca (2026-11-07) como salidas oficiales pasadas con su crónica y foto.
- Avisos por email (Gmail ya configurado): alguien se apunta a tu salida; te aceptan (con el enlace de WhatsApp) o te rechazan; un aceptado se da de baja.

## Fuera de alcance (iteraciones siguientes)
Notificaciones push (Firebase + web push), material, encuestas, cuotas.

## Decisiones (Adrià)
- Push aparte; mientras tanto, email.
- Fotos de salidas oficiales públicas; los nombres de quién fue, solo para socios.

## Enfoques considerados
1. **Elegido:** todo en Supabase (tablas + RLS + funciones SQL para las transiciones de estado) y la app llamando a esas funciones. Las reglas viven en la base de datos y se prueban con pgTAP, como en la fase 1.
2. Lógica en Edge Functions: más código Deno, más difícil de probar, sin ventaja para este tamaño.
3. Contenido de Sortides como archivos en el repo (markdown): gratis y simple para las 2 seed, pero obliga a hacer PR para cada crónica. Descartado; solo las fotos seed van como archivos estáticos.

## Decisiones del builder
- `events.is_public`: privada → siempre privada; el resto (oficial, reunión, evento) configurable y **por defecto privado** (decisión 2026-12-14, migración `20261214000024`).
- Enlace de WhatsApp en tabla aparte (`event_links`) para que RLS lo oculte por fila.
- Inscripción en una tabla `event_participants` con estado `pending|accepted|rejected` (salidas) o `going|not_going` (reunión/evento). Transiciones solo mediante funciones `security definer`.
- Quién ve participantes: organizador y admin, todos con estado; socios, solo aceptados/van; el propio usuario, su fila.
- Crónica (`outing_reports`): una por evento, la escribe el organizador o un admin. "Quién fue" = lista de usuarios (por defecto los aceptados) + texto libre para invitados.
- Fotos: hasta 6 por crónica, comprimidas en el móvil/navegador (lado largo 1600 px, JPEG 0.7) en el bucket público `report-photos`. Portadas en `event-covers` (público). Actas en `minutes` (privado, solo socios).
- Fotos seed: archivos estáticos en `public/seed/` (Pedraforca recomprimida), referenciados por URL.
- Fechas en hora de Madrid al mostrarlas; guardadas como `timestamptz`.
