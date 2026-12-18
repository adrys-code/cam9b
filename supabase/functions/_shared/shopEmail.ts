// Pure module (no Deno/Node APIs) so it runs in the Edge Functions and in Jest: the Botiga's four
// emails, in the recipient's language. Never names the payment provider.
import { actorFirstName } from './actorName.ts';
import { renderEmail, type EmailItemList, type EmailLink } from './emailLayout.ts';
import { euros, orderRef, variantLabel } from './shopCatalogue.ts';

export type ShopEmailKind = 'paid_buyer' | 'paid_admin' | 'ready' | 'picked_up';
export type ShopEmailLang = 'ca' | 'es';

export type ShopEmailLine = {
  productName: string;
  model: string;
  colorName: string;
  size: string;
  quantity: number;
  unitPriceCents: number;
  /** shop_order_lines.photo: the chosen colour's photo, a site path (/productes/…), a full URL or a shop-photos upload. */
  photo?: string | null;
};

export type ShopEmailData = {
  orderNumber: number;
  /** Who the email greets (buyer) or names (admins). */
  buyerName: string;
  /** The buyer's email: names them in the admins' subject when they have no name. */
  buyerEmail?: string | null;
  /** Public base URL of the shop-photos bucket (…/storage/v1/object/public/shop-photos), for uploaded photos. */
  photoStorageUrl?: string;
  lines: ShopEmailLine[];
  /** The handling fee («Despeses de gestió») included in totalCents; 0 or absent = none. */
  handlingCents?: number;
  totalCents: number;
  pickupPlace: string;
  pickupHours: string;
  leadTime: string;
};

/** A paragraph, or the order lines: rows with photos in the HTML, `text` in the plain-text part. */
type Block = string | (EmailItemList & { text: string });
type Copy = { subject: string; title: string; paragraphs: Block[]; button: EmailLink };

const lineText = (l: ShopEmailLine, withPrice: boolean) => {
  const name = [l.productName, variantLabel({ model: l.model, colorName: l.colorName, size: l.size })].filter(Boolean).join(' · ');
  const qty = l.quantity > 1 ? ` ×${l.quantity}` : '';
  return withPrice ? `${name}${qty} — ${euros(l.quantity * l.unitPriceCents)}` : `${name} — ${l.quantity}`;
};

/** Absolute address of a line's photo for an email, or null (no photo, or an upload with no bucket address). */
export function shopPhotoEmailUrl(photo: string | null | undefined, siteUrl: string, storageUrl?: string): string | null {
  if (!photo) return null;
  if (/^https?:\/\//.test(photo)) return photo;
  if (photo.startsWith('/')) return `${siteUrl.replace(/\/$/, '')}${photo}`;
  return storageUrl ? `${storageUrl.replace(/\/$/, '')}/${photo.replace(/^\/+/, '')}` : null;
}

const HANDLING_LABEL: Record<ShopEmailLang, string> = { ca: 'Despeses de gestió', es: 'Gastos de gestión' };

/** The order lines as a block: with prices (the handling fee, if any, and the total) or with quantities only. */
function linesBlock(d: ShopEmailData, site: string, withPrice: boolean, totalLabel: string, lang: ShopEmailLang): Block {
  const items = d.lines.map((l) => {
    const variant = variantLabel({ model: l.model, colorName: l.colorName, size: l.size });
    const qty = `×${l.quantity}`;
    return {
      name: l.productName,
      detail: withPrice ? [variant, l.quantity > 1 ? qty : ''].filter(Boolean).join(' · ') : variant,
      aside: withPrice ? euros(l.quantity * l.unitPriceCents) : qty,
      imageUrl: shopPhotoEmailUrl(l.photo, site, d.photoStorageUrl),
    };
  });
  const textLines = d.lines.map((l) => lineText(l, withPrice));
  const handling = d.handlingCents ?? 0;
  if (withPrice && handling > 0) {
    items.push({ name: HANDLING_LABEL[lang], detail: '', aside: euros(handling), imageUrl: null });
    textLines.push(`${HANDLING_LABEL[lang]} — ${euros(handling)}`);
  }
  const text = textLines.join('\n');
  return withPrice
    ? { items, total: { label: totalLabel, value: euros(d.totalCents) }, text: `${text}\n${totalLabel}: ${euros(d.totalCents)}` }
    : { items, text };
}

const greet = (name: string, lang: ShopEmailLang) => (name.trim() ? `Hola ${name.trim().split(/\s+/)[0]},` : lang === 'es' ? 'Hola,' : 'Hola,');

function copyFor(kind: ShopEmailKind, lang: ShopEmailLang, d: ShopEmailData, site: string): Copy {
  const ref = `#${orderRef(d.orderNumber)}`;
  const priced = linesBlock(d, site, true, 'Total', lang);
  const counted = linesBlock(d, site, false, 'Total', lang);
  const total = euros(d.totalCents);
  const where = `📍 ${d.pickupPlace}\n🕖 ${d.pickupHours}`;
  const orders = { label: lang === 'es' ? 'Ver los pedidos' : 'Veure les comandes', url: `${site}/profile/comandes` };
  // The admins' subject names the buyer: «CAM 9B · Adrian · Nova comanda #B-0007 · 51,00 €».
  const actor = actorFirstName(d.buyerName, d.buyerEmail);
  const byActor = actor ? `${actor} · ` : '';
  if (lang === 'es') {
    switch (kind) {
      case 'paid_buyer':
        return {
          subject: `CAM 9B · Pedido recibido ${ref}`,
          title: `Pedido recibido ${ref}`,
          paragraphs: [greet(d.buyerName, lang), 'Hemos recibido el pago de tu pedido.', priced, `Se hace por encargo (${d.leadTime}). Te avisaremos cuando llegue a ${d.pickupPlace}.`],
          button: orders,
        };
      case 'paid_admin':
        return {
          subject: `CAM 9B · ${byActor}Nuevo pedido ${ref} · ${total}`,
          title: `Nuevo pedido ${ref}`,
          paragraphs: [`${d.buyerName || 'Alguien'} ha hecho un pedido de ${total}.`, counted, `Gestiónalo en ${site}/admin/botiga`],
          button: { label: 'Gestionar la tienda', url: `${site}/admin/botiga` },
        };
      case 'ready':
        return {
          subject: `CAM 9B · Ya puedes recoger el pedido ${ref}`,
          title: 'Ya puedes recoger el pedido',
          paragraphs: [greet(d.buyerName, lang), `Tu pedido ${ref} ya está en La Masia.`, counted, where, 'Di el número de pedido cuando vengas.'],
          button: orders,
        };
      case 'picked_up':
        return {
          subject: `CAM 9B · Pedido recogido. ¡Gracias!`,
          title: 'Pedido recogido. ¡Gracias!',
          paragraphs: [greet(d.buyerName, lang), `Hemos marcado el pedido ${ref} como recogido. ¡Que lo disfrutes en la montaña!`, counted],
          button: orders,
        };
    }
  }
  switch (kind) {
    case 'paid_buyer':
      return {
        subject: `CAM 9B · Comanda rebuda ${ref}`,
        title: `Comanda rebuda ${ref}`,
        paragraphs: [greet(d.buyerName, lang), 'Hem rebut el pagament de la teva comanda.', priced, `Es fa per encàrrec (${d.leadTime}). T'avisarem quan arribi a ${d.pickupPlace}.`],
        button: orders,
      };
    case 'paid_admin':
      return {
        subject: `CAM 9B · ${byActor}Nova comanda ${ref} · ${total}`,
        title: `Nova comanda ${ref}`,
        paragraphs: [`${d.buyerName || 'Algú'} ha fet una comanda de ${total}.`, counted, `Gestiona-la a ${site}/admin/botiga`],
        button: { label: 'Gestionar la botiga', url: `${site}/admin/botiga` },
      };
    case 'ready':
      return {
        subject: `CAM 9B · Ja pots recollir la comanda ${ref}`,
        title: 'Ja pots recollir la comanda',
        paragraphs: [greet(d.buyerName, lang), `La teva comanda ${ref} ja és a La Masia.`, counted, where, 'Digues el número de comanda quan vinguis.'],
        button: orders,
      };
    case 'picked_up':
      return {
        subject: 'CAM 9B · Comanda recollida. Gràcies!',
        title: 'Comanda recollida. Gràcies!',
        paragraphs: [greet(d.buyerName, lang), `Hem marcat la comanda ${ref} com a recollida. Que la gaudeixis a la muntanya!`, counted],
        button: orders,
      };
  }
}

/** The email (subject, plain text and HTML) for one Botiga notice. */
export function buildShopEmail(kind: ShopEmailKind, lang: string | null | undefined, data: ShopEmailData, siteUrl: string) {
  const l: ShopEmailLang = lang === 'es' ? 'es' : 'ca';
  const c = copyFor(kind, l, data, siteUrl.replace(/\/$/, ''));
  const html = renderEmail({ lang: l, title: c.title, paragraphs: c.paragraphs, button: c.button });
  const text = [...c.paragraphs.map((b) => (typeof b === 'string' ? b : b.text)), `${c.button.label}: ${c.button.url}`].join('\n\n');
  return { subject: c.subject, text, html };
}

/** Where the push for a notice opens in the app. */
export const shopNoticeRoute = (kind: ShopEmailKind) => (kind === 'paid_admin' ? '/admin/botiga' : '/profile/comandes');
