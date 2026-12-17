// Pure module (no Deno/Node APIs) so it runs in the Edge Functions and in Jest: the Botiga's four
// emails, in the recipient's language. Never names the payment provider.
import { renderEmail, type EmailLink } from './emailLayout.ts';
import { euros, orderRef, variantLabel } from './shopCatalogue.ts';

export type ShopEmailKind = 'paid_buyer' | 'paid_admin' | 'ready' | 'picked_up';
export type ShopEmailLang = 'ca' | 'es';

export type ShopEmailLine = { productName: string; model: string; colorName: string; size: string; quantity: number; unitPriceCents: number };

export type ShopEmailData = {
  orderNumber: number;
  /** Who the email greets (buyer) or names (admins). */
  buyerName: string;
  lines: ShopEmailLine[];
  totalCents: number;
  pickupPlace: string;
  pickupHours: string;
  leadTime: string;
};

type Copy = { subject: string; title: string; paragraphs: string[]; button: EmailLink };

const lineText = (l: ShopEmailLine, withPrice: boolean) => {
  const name = [l.productName, variantLabel({ model: l.model, colorName: l.colorName, size: l.size })].filter(Boolean).join(' · ');
  const qty = l.quantity > 1 ? ` ×${l.quantity}` : '';
  return withPrice ? `${name}${qty} — ${euros(l.quantity * l.unitPriceCents)}` : `${name} — ${l.quantity}`;
};

const greet = (name: string, lang: ShopEmailLang) => (name.trim() ? `Hola ${name.trim().split(/\s+/)[0]},` : lang === 'es' ? 'Hola,' : 'Hola,');

function copyFor(kind: ShopEmailKind, lang: ShopEmailLang, d: ShopEmailData, site: string): Copy {
  const ref = `#${orderRef(d.orderNumber)}`;
  const priced = d.lines.map((l) => lineText(l, true)).join('\n');
  const counted = d.lines.map((l) => lineText(l, false)).join('\n');
  const total = euros(d.totalCents);
  const where = `📍 ${d.pickupPlace}\n🕖 ${d.pickupHours}`;
  const orders = { label: lang === 'es' ? 'Ver mis pedidos' : 'Veure les meves comandes', url: `${site}/profile/comandes` };
  if (lang === 'es') {
    switch (kind) {
      case 'paid_buyer':
        return {
          subject: `CAM 9B · Pedido recibido ${ref}`,
          title: `Pedido recibido ${ref}`,
          paragraphs: [greet(d.buyerName, lang), 'Hemos recibido el pago de tu pedido.', `${priced}\nTotal: ${total}`, `Se hace por encargo (${d.leadTime}). Te avisaremos cuando llegue a ${d.pickupPlace}.`],
          button: orders,
        };
      case 'paid_admin':
        return {
          subject: `CAM 9B · Nuevo pedido ${ref}`,
          title: `Nuevo pedido ${ref}`,
          paragraphs: [`${d.buyerName || 'Alguien'} ha hecho un pedido de ${total}.`, counted, `Gestiónalo en ${site}/admin/botiga`],
          button: { label: 'Gestionar la tienda', url: `${site}/admin/botiga` },
        };
      case 'ready':
        return {
          subject: `CAM 9B · Ya puedes recoger el pedido ${ref}`,
          title: 'Ya puedes recoger el pedido',
          paragraphs: [greet(d.buyerName, lang), `Tu pedido ${ref} ya está en La Masia.`, where, 'Di el número de pedido cuando vengas.'],
          button: orders,
        };
      case 'picked_up':
        return {
          subject: `CAM 9B · Pedido recogido. ¡Gracias!`,
          title: 'Pedido recogido. ¡Gracias!',
          paragraphs: [greet(d.buyerName, lang), `Hemos marcado el pedido ${ref} como recogido. ¡Que lo disfrutes en la montaña!`],
          button: orders,
        };
    }
  }
  switch (kind) {
    case 'paid_buyer':
      return {
        subject: `CAM 9B · Comanda rebuda ${ref}`,
        title: `Comanda rebuda ${ref}`,
        paragraphs: [greet(d.buyerName, lang), 'Hem rebut el pagament de la teva comanda.', `${priced}\nTotal: ${total}`, `Es fa per encàrrec (${d.leadTime}). T'avisarem quan arribi a ${d.pickupPlace}.`],
        button: orders,
      };
    case 'paid_admin':
      return {
        subject: `CAM 9B · Nova comanda ${ref}`,
        title: `Nova comanda ${ref}`,
        paragraphs: [`${d.buyerName || 'Algú'} ha fet una comanda de ${total}.`, counted, `Gestiona-la a ${site}/admin/botiga`],
        button: { label: 'Gestionar la botiga', url: `${site}/admin/botiga` },
      };
    case 'ready':
      return {
        subject: `CAM 9B · Ja pots recollir la comanda ${ref}`,
        title: 'Ja pots recollir la comanda',
        paragraphs: [greet(d.buyerName, lang), `La teva comanda ${ref} ja és a La Masia.`, where, 'Digues el número de comanda quan vinguis.'],
        button: orders,
      };
    case 'picked_up':
      return {
        subject: 'CAM 9B · Comanda recollida. Gràcies!',
        title: 'Comanda recollida. Gràcies!',
        paragraphs: [greet(d.buyerName, lang), `Hem marcat la comanda ${ref} com a recollida. Que la gaudeixis a la muntanya!`],
        button: orders,
      };
  }
}

/** The email (subject, plain text and HTML) for one Botiga notice. */
export function buildShopEmail(kind: ShopEmailKind, lang: string | null | undefined, data: ShopEmailData, siteUrl: string) {
  const l: ShopEmailLang = lang === 'es' ? 'es' : 'ca';
  const c = copyFor(kind, l, data, siteUrl.replace(/\/$/, ''));
  const html = renderEmail({ lang: l, title: c.title, paragraphs: c.paragraphs, button: c.button });
  const text = [...c.paragraphs, `${c.button.label}: ${c.button.url}`].join('\n\n');
  return { subject: c.subject, text, html };
}

/** Where the push for a notice opens in the app. */
export const shopNoticeRoute = (kind: ShopEmailKind) => (kind === 'paid_admin' ? '/admin/botiga' : '/profile/comandes');
