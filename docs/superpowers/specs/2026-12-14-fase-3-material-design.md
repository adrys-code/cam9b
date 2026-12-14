# Fase 3 · Material — diseño

**Fuente:** `2026-12-14-cam9b-design.md` §3.5 (material), §3.8 (avisos), §9 (fase 3). Adrià: "vamos adelante con siguientes iteraciones".

## Para qué
Hoy nadie sabe qué material del club hay en la Masia, quién lo tiene ni cuándo vuelve. Objetivo: cualquier socio ve qué hay libre para unas fechas y lo reserva en un minuto; el admin ve qué falta por devolver.

## Alcance
- **Inventario** (solo admin crea/edita/archiva): nombre, categoría, foto, cantidad total (unidades, no piezas), notas.
- **Reservas** (solo socios, sin aprobación): artículo, cantidad, fecha de recogida y de devolución. Solo si hay unidades libres en ese rango.
- **Estados:** reservada → recogida → devuelta, o cancelada (antes de recoger). Los marca el propio socio (y el admin).
- **Ocupación:** una reserva no devuelta ni cancelada ocupa sus unidades desde la recogida hasta la devolución, **o hasta hoy si ya ha pasado la fecha sin devolver**.
- **Incidencias:** texto opcional al devolver → email al admin.
- **Avisos por email:** nueva reserva → admin; incidencia → admin; devolución vencida → socio (una vez al día como máximo).
- **Vistas:** `/material` (socios: inventario con disponibilidad para unas fechas, reservar, mis reservas); `/admin/material` (admin: artículos, reservas abiertas, vencidas).

## Fuera de alcance
Push (iteración aparte), cobro/fianza, piezas individuales con número de serie, aprobación de reservas, material de socios particulares.

## Enfoques considerados
1. **Disponibilidad calculada en una función SQL con bloqueo** (elegida): `reserve_gear` bloquea la fila del artículo (`for update`), calcula las unidades ocupadas en el rango y rechaza si no caben. Evita dobles reservas simultáneas sin tablas extra.
2. Tabla de "unidades por día" (calendario de stock): consultas simples pero hay que mantenerla en cada cambio; excesivo para un club.
3. Comprobar en la app: rápido pero permite sobre-reservas con dos socios a la vez. Descartado.

## Decisiones del builder (Claude)
- Categorías fijas: `rope` (cuerdas), `hardware` (mosquetones, cintas, aseguradores), `protection` (cascos, arneses), `snow` (piolets, crampones, raquetas), `camping`, `other`.
- Fechas como `date` (día de recogida y de devolución, inclusivas), zona Madrid.
- Cancelar solo mientras está `reserved`. Al quitar el rol de socio, sus reservas abiertas siguen visibles para el admin.
- Avisos de vencidas: Edge Function `gear-overdue`, idempotente (`last_reminded_at`, máx. una vez al día por reserva), llamada a diario desde el workflow `keepalive.yml` (ya existe, gratis). Sin secreto nuevo: la función solo envía a quien tiene material vencido.
- Fotos en bucket público `gear-photos`; solo el admin sube.
- El material es privado (diseño §2): solo socios ven el inventario. La tarjeta "Material" de la home enlaza a `/material`; quien no es socio ve una invitación a hacerse socio.
