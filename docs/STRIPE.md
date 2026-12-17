# Pago online de la quota (Stripe)

Un socio paga la quota anual desde su perfil (tarjeta «Quota <año>» → «Pagar online») con Stripe
Checkout. Cuando Stripe confirma el pago, la función `stripe-webhook` marca la quota como pagada en
`membership_fees`, exactamente donde la marca un admin a mano en Tresoreria → Quotes, y guarda el id
de la sesión y del pago de Stripe. En Tresoreria esos pagos salen como «Pagada online (Stripe)».

## Cómo funciona

- **Funciones**: `fee-checkout` (la llama el socio con su JWT: calcula el importe y crea la sesión de
  Checkout) y `stripe-webhook` (pública, `--no-verify-jwt`: solo acepta peticiones con una firma de
  Stripe válida). Las despliega el workflow Deploy al hacer merge a `main`.
- **Importe**: siempre calculado en el servidor, nunca lo manda la app. Es lo mismo que muestra la
  ficha de soci: quota CAM 9B + parte de la federación de la llicència elegida para el año (catálogo
  en `supabase/functions/_shared/licenceCatalogue.ts`), y, si es mayor que 0, una línea aparte
  «Despeses de gestió» con el importe que fijan los admins en Tresoreria → Quotes (por defecto 0).
- **Año**: el del catálogo más nuevo (el de la ficha de soci, ahora 2027).
- **Sin secretos no hay nada**: si falta `STRIPE_SECRET_KEY` o `STRIPE_WEBHOOK_SECRET`, las dos
  funciones responden 503 y el perfil no muestra el botón. Se puede mergear sin claves.
- **Idempotente**: cada sesión se registra una sola vez (los reintentos de Stripe no cambian nada).
  Nunca se sobrescribe una quota ya marcada: si alguien paga online una quota que un admin ya había
  marcado, el webhook lo deja en el log (`already_paid`) y hay que devolver el pago desde Stripe.
  Igual si quien paga ya no es socio cuando llega el webhook (`not_member`): no se marca nada y hay
  que devolver el pago. Si un admin desmarca en Quotes una quota pagada online, se pierde el id de
  Stripe guardado (el pago sigue en el dashboard de Stripe).
- **Métodos de pago**: tarjeta. SEPA (domiciliación) es opcional: ver abajo.

## Nada de claves en el repo

Todo lo que depende de la cuenta de Stripe vive **solo** en los secretos de las Edge Functions de
Supabase. Nunca en el repo, ni en `.env` subidos, ni claves de test. Los precios van en línea
(`price_data`), sin productos ni precios creados en Stripe, así que no hay ids de una cuenta concreta.

| Secreto | Qué es |
| --- | --- |
| `STRIPE_SECRET_KEY` | Clave secreta o restringida de la cuenta (`sk_…` / `rk_…`, de test o live). |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del endpoint del webhook (`whsec_…`). |
| `STRIPE_PAYMENT_METHODS` | Opcional. Por defecto `card`. Ej.: `card,sepa_debit`. |

`SITE_URL` (ya existente) sirve de vuelta por defecto; los previews `pr-N.cam9b.pages.dev` y
`localhost` vuelven a su propio sitio.

## Configurar una cuenta (primero en modo test, luego live)

Se hace igual con la cuenta personal del propietario ahora y con la del club más adelante.

1. **Clave de API** (Dashboard de Stripe → Developers → API keys, con el interruptor «Test mode»):
   - Para la primera prueba en modo test, usa la «Secret key» estándar.
   - Más adelante (sobre todo en live) puedes cambiarla por una «Create restricted key» con
     permisos **Checkout Sessions: Write** (el resto «None»).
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
   - Guarda y copia el «Signing secret»: es `STRIPE_WEBHOOK_SECRET`.
3. **Secretos en Supabase** (necesita `supabase login`; solo el propietario):

   ```bash
   npx supabase secrets set --project-ref <project-ref> \
     STRIPE_SECRET_KEY=<clave-secreta-o-restringida> \
     STRIPE_WEBHOOK_SECRET=<signing-secret-del-endpoint>
   # Opcional, solo si SEPA está activado en la cuenta:
   npx supabase secrets set --project-ref <project-ref> STRIPE_PAYMENT_METHODS=card,sepa_debit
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

## SEPA (opcional)

Activa «SEPA Direct Debit» en Settings → Payment methods y pon `STRIPE_PAYMENT_METHODS=card,sepa_debit`.
SEPA tarda días: Checkout termina con el pago pendiente y la quota se marca cuando llega
`checkout.session.async_payment_succeeded`. Si falla (`async_payment_failed`), no se marca nada.

## Probar en local

```bash
npx supabase functions serve --no-verify-jwt --env-file supabase/functions/.env
```

con `supabase/functions/.env` (no se sube a git) con las claves **de test**. Para recibir webhooks en
local: `stripe listen --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook` (Stripe CLI;
usa el `whsec_…` que imprime como `STRIPE_WEBHOOK_SECRET`).
