# cam9b · Dominio `cam9b.cat` y correo

**Estado:** plan, no ejecutado. Se hará solo si el club decide tirar adelante la web (ver
`docs/MIGRATION.md`, paso 6). Escrito el 2026-12-17.

Ningún secreto va en este documento: el repo es público.

## Qué incluye comprar el dominio (y qué no)

Comprar un dominio en cdmon (https://www.cdmon.com/ca/dominis/registrar-dominis) da **el nombre**,
la gestión de DNS y la **redirección gratuita de correo**. **No incluye buzones de correo.**

- **Redirección (reenvío):** `info@cam9b.cat` no es un buzón; lo que llega se reenvía a otro buzón
  que ya existe (el Gmail del club). Sirve para **recibir**, no para enviar.
- **Buzón:** un sitio donde se guardan los correos, con su contraseña y su servidor para **enviar**.
  En cdmon es un producto aparte: «Hosting Mail», 10 buzones de 5 GB por 59,40 € (en la web no
  queda claro si es al año y si lleva IVA; mirarlo en el carrito).

Por eso **el Gmail del club se mantiene siempre**: es el buzón real donde se leen y desde donde se
envían los correos de `@cam9b.cat`, y además es la cuenta dueña de Google Cloud, Firebase, Supabase
y Cloudflare (ver `docs/MIGRATION.md`, «Modelo de cuentas»). Nadie fuera del club lo ve: los socios
solo ven `@cam9b.cat`.

## Direcciones

| Dirección | Uso | Cómo |
|---|---|---|
| `info@cam9b.cat` | Contacto público (web, redes) | Recibir: reenvío al Gmail del club. Responder: *Enviar como* desde Gmail |
| `cam9b@cam9b.cat` | Remitente de los avisos de la app (altas, contraseñas, esdeveniments, material) | Enviar: SMTP de Gmail con `SMTP_FROM="CAM 9B <cam9b@cam9b.cat>"`. Las respuestas se reenvían al Gmail |

Ambas cuestan 0 €: son reenvíos + *Enviar como* sobre el mismo Gmail.

## Opciones de correo

| | A · Reenvío + Gmail (recomendada) | B · Buzones de cdmon |
|---|---|---|
| Coste | 0 € | «Hosting Mail» (precio en el carrito) |
| Dónde se leen | En el Gmail del club | Webmail de cdmon o cualquier app de correo |
| Varias personas | Comparten el Gmail del club (o se reenvía a cada uno) | Cada uno con su buzón y su contraseña |
| Avisos de la app | SMTP de Gmail (~500/día) | SMTP de cdmon |

Se empieza con **A**. Si la junta quiere buzones separados, se pasa a **B** más adelante sin tocar
la web.

## Compra (la hace alguien de la junta)

- [ ] En cdmon, **solo el dominio** `cam9b.cat`, sin hosting (la web ya está gratis en Cloudflare
      Pages).
- [ ] **Titular: el club** (nombre y NIF de la asociación), no una persona. Cambiar el titular
      después es un trámite.
- [ ] Requisito del `.cat`: la web debe tener contenido en catalán o relacionado con la lengua y la
      cultura catalanas. La nuestra está en catalán.
- [ ] Mirar el precio de **renovación**, no solo el del primer año (suele ser de promoción).
- [ ] Activar **renovación automática** y **privacidad WHOIS**.
- [ ] Guardar el usuario de cdmon en el gestor de contraseñas del club.

## Configuración técnica (después de la compra)

1. [ ] Cloudflare (cuenta del club) → *Add a site* → `cam9b.cat` → plan Free. Cloudflare da dos
       *nameservers*.
2. [ ] cdmon → el dominio → servidores DNS → poner los dos de Cloudflare. (La web de cdmon permite
       modificar los DNS; si no deja poner servidores externos, preguntar al soporte.)
3. [ ] Pages → `cam9b` → Custom domains → `cam9b.cat` y `www.cam9b.cat`.
4. [ ] Email Routing → activar → reglas `info@cam9b.cat` y `cam9b@cam9b.cat` → Gmail del club.
       Cloudflare añade los registros MX y SPF.
5. [ ] SPF: que el registro TXT de `cam9b.cat` incluya Google, para que lo enviado desde Gmail no
       vaya a spam: `v=spf1 include:_spf.mx.cloudflare.net include:_spf.google.com ~all`.
       Añadir también un DMARC básico: `_dmarc` TXT `v=DMARC1; p=none`.
6. [ ] Gmail del club → Configuración → Cuentas → *Enviar como* → añadir `info@cam9b.cat` y
       `cam9b@cam9b.cat`, servidor `smtp.gmail.com`, puerto 587, usuario el Gmail y una contraseña de
       aplicación. Confirmar con el código que llega por el reenvío.
7. [ ] Avisos de la app: secreto de Edge Functions `SMTP_FROM="CAM 9B <cam9b@cam9b.cat>"` y el mismo
       remitente en Supabase → Auth → SMTP Settings.
8. [ ] Cambiar `https://cam9b.pages.dev` por `https://cam9b.cat` en todo lo que lista
       `docs/MIGRATION.md`, paso 6 (`EXPO_PUBLIC_SITE_URL`, `SITE_URL`, Auth → URL Configuration,
       clave de mapas, plantillas de email, OAuth de Google).
9. [ ] Probar: abrir `https://cam9b.cat`, enviar un correo a `info@cam9b.cat`, responder desde Gmail
       como `info@`, registrar un usuario de prueba y ver que el aviso llega de `cam9b@cam9b.cat`
       y no está en spam.
10. [ ] Publicar un APK nuevo (la app lleva el dominio dentro).

`cam9b.pages.dev` sigue funcionando; se puede redirigir al dominio.
