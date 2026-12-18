# Pago online de la quota (Stripe)

Un socio paga la quota anual desde su perfil (tarjeta «Quota <año>» → «Pagar online») con Stripe
Checkout. Cuando Stripe confirma el pago, la función `stripe-webhook` marca la quota como pagada en
`membership_fees`, exactamente donde la marca un admin a mano en Tresoreria → Quotes, y guarda el id
de la sesión y del pago de Stripe, y el desglose del importe. En Tresoreria esos pagos salen como
«Pagada online (Stripe)».

## Cómo funciona

- **Funciones**: `fee-checkout` (la llama el socio con su JWT: calcula el importe y crea la sesión de
  Checkout) y `stripe-webhook` (pública, `--no-verify-jwt`: solo acepta peticiones con una firma de
  Stripe válida). Las despliega el workflow Deploy al hacer merge a `main`.
- **Importe**: siempre calculado en el servidor, nunca lo manda la app. Es lo mismo que muestra la
  ficha de soci: quota CAM 9B + parte de la federación de la llicència elegida para el año. **Sin
  «Despeses de gestió»**: desde el 2026-12 solo se cobran en las comandas de la Botiga (ver abajo);
  `fee-checkout` pasa siempre 0 y el desglose guarda `handling_cents = 0`. Todos los precios se
  editan en Tresoreria → Quotes, por año:
  - **Quota CAM 9B** = el importe de la quota del año (`membership_fee_years.amount_cents`), el
    mismo que cuentan las marcas manuales. Una sola fuente: ya no hay que igualarlos a mano.
  - **Llicències** = «Preus de les llicències <any>» (tabla `licence_prices`: año, federación FEEC/
    FEDME, código A–E, céntimos; la lee cualquier usuario con sesión, la escriben los admins con
    `set_licence_prices`). Al abrir un año («Inicialitzar l'exercici», `set_fee_year`) se copian los
    precios del año anterior; luego el admin los ajusta.
  - Sin quota o sin los diez precios de llicència de un año, ese año no tiene catálogo: la ficha no
    muestra importes y no se puede pagar online (`no_catalogue`).
- **Año**: el más nuevo que los admins han abierto en Tresoreria (una fila en
  `membership_fee_years`: «Inicialitzar l'exercici» o el importe de la quota del año). Abrir el 2027
  → los socios ven y pagan «Quota 2027»; abrir el 2028 → «Quota 2028». `fee-checkout` lo lee en el
  servidor (la app nunca manda el año) y la tarjeta del perfil y la «Fitxa de soci» siguen el mismo
  año (la llicència se elige para ese año; sin fila en `member_licences` para él, la tarjeta pide
  primero rellenar la ficha). Sin ningún año abierto no hay tarjeta de quota ni botón (la ficha usa
  el año más nuevo con precios de llicència). Los años anteriores sin pagar **no** se pagan online
  (el 2026 tampoco: nunca tuvo precios de llicència, así que sale el estado sin botón); los marca un
  admin en Quotes.
- **La llicència es de paso**: quien se federa paga quota + llicència en un solo pago, pero el club
  solo se queda la quota (y las «Despeses de gestió» de los pagos antiguos que las llevaban); la parte de la llicència (con la habilitació
  FEDME si toca) la cobra para la federación y luego la paga a la FEEC o a la FEDME. El desglose
  (quota, llicència con federación y código, despeses) se fija en la sesión de Checkout al crearla
  (metadata) y se guarda con el pago (`membership_fees.stripe_club_cents`, `stripe_licence_cents`,
  `stripe_handling_cents`, `stripe_licence_federation`, `stripe_licence_code`). Así un pago SEPA que
  se confirma días después guarda lo que se cobró, aunque entretanto cambien precios o despeses.
- **Tresoreria**: como ingreso del club cuenta solo quota + despeses reales del pago online (las
  marcas manuales siguen contando el importe de la quota del año, como antes). En Moviments, la
  línea de un pago online con llicència dice «Llicència … cobrada per a la federació: … (no és
  ingrés del club)». En Llicències, la tarjeta «Llicències cobrades online <any>» suma lo cobrado
  por llicència (federación y código) y lo que hay que pagar a la FEEC y a la FEDME.
  Ojo: la transferencia del club a la FEEC/FEDME **no** se apunta como despesa en Moviments (la
  parte de la llicència nunca contó como ingreso); salda lo que dice esa tarjeta.
- **Sin secretos no hay nada**: si falta `STRIPE_SECRET_KEY` o `STRIPE_WEBHOOK_SECRET`, las dos
  funciones responden 503 y el perfil no muestra el botón. Se puede mergear sin claves.
- **Idempotente**: cada sesión se registra una sola vez (los reintentos de Stripe no cambian nada).
- **Nadie paga dos veces**:
  - Con la quota pagada no hay botón, y `fee-checkout` responde 409 (`paid`); con un SEPA en
    trámite, 409 (`processing`).
  - Como mucho una sesión de Checkout abierta por socio y año (tabla `stripe_fee_sessions`, solo
    service role). Si el socio vuelve a pulsar «Pagar online», se reutiliza la sesión abierta si el
    importe es el mismo; si no, se caduca (`POST /v1/checkout/sessions/{id}/expire`) antes de crear
    otra. Si ya no se puede caducar porque se acaba de completar, no se crea otra.
  - Última defensa: si aun así llega un pago para una quota ya marcada (por un admin o por otra
    sesión), el webhook lo **devuelve solo** (`POST /v1/refunds` con el `payment_intent`, motivo
    `duplicate`, `Idempotency-Key` por sesión para no devolver dos veces) y lo deja en el log
    (`already_paid, refunded …`). No hace falta devolver nada a mano. Si la devolución falla, el
    webhook responde 500 y Stripe lo reintenta.
  - Si quien paga ya no es socio cuando llega el webhook (`not_member`), no se marca nada y queda en
    el log: hay que mirarlo (y devolverlo) en Stripe.
  - Si un admin desmarca en Quotes una quota pagada online, se pierden el id de Stripe y el desglose
    guardados (el pago sigue en el dashboard de Stripe).
- **Métodos de pago**: tarjeta y SEPA (domiciliación) por defecto. Ver abajo.

## Botiga (comandas de la tienda)

La Botiga (`/botiga`) cobra con la misma cuenta, el mismo endpoint y los mismos cuatro eventos: **no
hay que tocar nada en Stripe**.

- **Quién**: cualquier usuario registrado (socio o no). El carrito se guarda en `shop_cart_items`.
- **Función `shop-checkout`** (JWT del usuario): lee su carrito en el servidor, lo valora con los
  precios de `shop_products` (`priceCart` en `_shared/shopCatalogue.ts`; la app nunca manda precios),
  abre una comanda `pending` en `shop_orders` (con las líneas copiadas a `shop_order_lines`) y crea la
  sesión de Checkout con `allowed_payment_method_types` tarjeta + SEPA (si la cuenta no tiene SEPA,
  reintenta solo con tarjeta). Metadata: `kind = shop_order`, `order_id`, `user_id`. Antes caduca las
  sesiones abiertas de comandas anteriores del mismo usuario; si una ya se pagó o está en trámite,
  responde 409 (`paid` / `processing`).
- **«Despeses de gestió»**: el importe único que fijan los admins en Admin › Botiga →
  Recollida («Despeses de gestió de la Botiga»; antes estaba en Tresoreria → Quotes; mismo ajuste
  `payment_settings.handling_fee_cents` y RPC `set_handling_fee`, por defecto 0) se cobra en cada comanda de la Botiga, si
  es mayor que 0, como última línea de Checkout «Despeses de gestió». `shop-checkout` lo lee una vez
  y lo pasa a `shop_open_order(..., p_handling_cents)` y al formulario de Checkout: la comanda lo
  guarda en `shop_orders.handling_cents` y su `total_cents` = líneas + despeses, así que el
  `amount_total` de Stripe coincide con el total y `record_shop_payment` no la devuelve. El cliente
  lo ve antes de pagar (carrito, «La teva comanda», barra inferior, cajón del carrito) con
  `shop_handling_fee()` (anon y authenticated; `payment_settings` sigue siendo solo para admins), y
  luego en la página de la comanda y en el correo «Comanda rebuda». En Tresoreria la comanda cuenta
  entera (`treasury_shop_income`, despeses incluidas).
- **Webhook**: `stripe-webhook` mira `metadata.kind` después de verificar la firma; las sesiones
  `shop_order` van a `handleShopEvent` (`_shared/stripeShop.ts`) y las demás siguen el camino de la
  quota. `record_shop_payment` marca la comanda como pagada una sola vez (los reintentos no hacen
  nada) y vacía del carrito lo comprado. SEPA: con `completed` + `unpaid` la comanda pasa a
  «Pagament en tràmit» (y el carrito se vacía); `async_payment_succeeded` la marca pagada;
  `async_payment_failed` o `expired` la cancelan.
- **Devolución automática** (`POST /v1/refunds`, `Idempotency-Key` `shop-refund-<sesión>`): si llega
  un pago para una comanda que no existe, que está cancelada, que tiene otra sesión, o cuyo importe no
  coincide con el total. Queda en el log.
- **Correos**: al pagar, al comprador («Comanda rebuda») y a los admins («Nova comanda», enlace a
  `/admin/botiga`); cuando un admin la marca «llesta» y «recollida», al comprador
  (`notify-shop`). En ca o es según el idioma de cada uno.
- **Tresoreria**: cada comanda pagada es un ingreso de categoría «Botiga» el día del pago
  (`treasury_shop_income`).
- **Nunca se nombra a Stripe ni «SEPA»** en la tienda: el botón es «Pagar <total>» (test en
  `src/shop/__tests__/noProviderNames.test.ts` y en los correos).

## Pendiente (propietario)

- **Precios FEEC/FEDME cada año**: al abrir un año nuevo en Tresoreria se copian los del año
  anterior; cuando la FEEC/FEDME publique los nuevos, ponerlos en Tresoreria → Quotes → «Preus de
  les llicències <any>» (sin tocar código).

## Nada de claves en el repo

Todo lo que depende de la cuenta de Stripe vive **solo** en los secretos de las Edge Functions de
Supabase. Nunca en el repo, ni en `.env` subidos, ni claves de test. Los precios van en línea
(`price_data`), sin productos ni precios creados en Stripe, así que no hay ids de una cuenta concreta.

| Secreto | Qué es |
| --- | --- |
| `STRIPE_SECRET_KEY` | Clave secreta o restringida de la cuenta (`sk_…` / `rk_…`, de test o live). |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del endpoint del webhook (`whsec_…`). |
| `STRIPE_PAYMENT_METHODS` | Opcional. Por defecto `card,sepa_debit`. Ej.: `card` para solo tarjeta. |

`SITE_URL` (ya existente) sirve de vuelta por defecto; los previews `pr-N.cam9b.pages.dev` y
`localhost` vuelven a su propio sitio.

## Configurar una cuenta (primero en modo test, luego live)

Se hace igual con la cuenta personal del propietario ahora y con la del club más adelante.

1. **Clave de API** (Dashboard de Stripe → Developers → API keys, con el interruptor «Test mode»):
   - Para la primera prueba en modo test, usa la «Secret key» estándar.
   - Más adelante (sobre todo en live) puedes cambiarla por una «Create restricted key» con
     permisos **Checkout Sessions: Write** (leer, crear y caducar sesiones) y **Refunds: Write**
     (devoluciones automáticas de pagos duplicados); el resto «None».
   - Si al pagar el log de `fee-checkout` dice que a la clave le falta un permiso, añádelo a la
     clave restringida (o usa la secret key estándar).
   - Cópiala: es el valor de `STRIPE_SECRET_KEY`.
2. **Endpoint del webhook** (Developers → Webhooks → «Add endpoint»):
   - URL: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`
     (`<project-ref>` es el id del proyecto de Supabase, el de la URL del dashboard).
   - Eventos:
     - `checkout.session.completed`
     - `checkout.session.async_payment_succeeded`
     - `checkout.session.async_payment_failed`
     - `checkout.session.expired`
   - Guarda y copia el «Signing secret»: es `STRIPE_WEBHOOK_SECRET`.
3. **Secretos en Supabase** (necesita `supabase login`; solo el propietario):

   ```bash
   npx supabase secrets set --project-ref <project-ref> \
     STRIPE_SECRET_KEY=<clave-secreta-o-restringida> \
     STRIPE_WEBHOOK_SECRET=<signing-secret-del-endpoint>
   # Opcional: solo tarjeta (por defecto se ofrecen tarjeta y SEPA):
   npx supabase secrets set --project-ref <project-ref> STRIPE_PAYMENT_METHODS=card
   ```

   No hace falta redesplegar: las funciones leen los secretos en cada petición.
4. **Probar en modo test**: entra como socio con la ficha del año rellenada, pulsa «Pagar online»,
   paga con la tarjeta de prueba `4242 4242 4242 4242` (cualquier fecha futura y CVC). Al volver al
   perfil la quota sale «Pagada el …» (si el webhook tarda unos segundos, la tarjeta lo vuelve a
   mirar sola). En Tresoreria → Quotes sale «Pagada online el …». En Stripe → Webhooks se ve la
   entrega con respuesta 200.
5. **Pasar a live**: repite 1–3 con el interruptor «Test mode» apagado (clave live, endpoint live
   con su propio signing secret) y vuelve a ejecutar `supabase secrets set` con los valores live.
   Para volver a apagarlo todo: `npx supabase secrets unset --project-ref <project-ref> STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET`.

## Cambiar de cuenta (de la personal a la del club)

1. En la cuenta nueva: pasos 1 y 2 (clave + endpoint con los mismos eventos y la misma URL).
2. Paso 3 con los valores nuevos (sobrescribe los anteriores).
3. En la cuenta antigua: desactiva o borra el endpoint del webhook y revoca la clave.

Los pagos ya registrados no cambian (guardan su id de sesión de la cuenta antigua). Las sesiones
abiertas con la cuenta antigua que se paguen después del cambio llegarían al endpoint antiguo: si
quedara alguna, márcala a mano en Quotes.

## SEPA (domiciliación)

Se ofrece por defecto junto con la tarjeta, pero **hay que activarlo en la cuenta**: Dashboard de
Stripe → Settings → Payment methods → «SEPA Direct Debit» (en test y en live). Mientras no esté
activado, Stripe rechaza crear la sesión con `sepa_debit`: `fee-checkout` lo detecta y reintenta una
vez solo con tarjeta, así el pago nunca se rompe (queda en el log de `fee-checkout`).

SEPA tarda unos días hábiles en confirmarse:

1. Checkout termina con el pago pendiente (`checkout.session.completed` con `payment_status`
   `unpaid`): la sesión queda «en trámite». El perfil muestra «Pagament en tràmit (SEPA)», sin
   botón, y `fee-checkout` no crea otra sesión (409 `processing`).
2. Cuando llega `checkout.session.async_payment_succeeded`, la quota se marca como pagada.
3. Si falla (`checkout.session.async_payment_failed`) o la sesión caduca (`checkout.session.expired`),
   no se marca nada y el socio puede volver a pagar.

Para probarlo en modo test, usa el IBAN de prueba `DE89370400440532013000` (se confirma a los pocos
minutos).

## Probar en local

```bash
npx supabase functions serve --no-verify-jwt --env-file supabase/functions/.env
```

con `supabase/functions/.env` (no se sube a git) con las claves **de test**. Para recibir webhooks en
local: `stripe listen --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook` (Stripe CLI;
usa el `whsec_…` que imprime como `STRIPE_WEBHOOK_SECRET`).
