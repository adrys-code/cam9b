// Pure module (no Deno/Node APIs) so it runs in the Edge Functions and in Jest.
// `.ts` extension: Deno needs it; tsconfig allows it (allowImportingTsExtensions).
// renderEmail escapes title, paragraphs and links: pass raw strings, never pre-escaped ones.
import { actorFirstName } from './actorName.ts';
import { renderEmail, type EmailLink } from './emailLayout.ts';
import { shopPhotoEmailUrl } from './shopEmail.ts';

export type GearEmailKind = 'reserved' | 'incident' | 'overdue' | 'returned';
type GearEmailLang = 'ca' | 'es';

export type GearEmailParams = {
  /** Site root (the function's SITE_URL); links go to /material or /admin/material. */
  siteUrl: string;
  itemName: string;
  personName: string;
  /** The member's email: names them in the admins' subject when they have no name. */
  personEmail?: string | null;
  qty: number;
  /** YYYY-MM-DD */
  pickupDate: string;
  /** YYYY-MM-DD */
  returnDate: string;
  incident?: string | null;
};

type Mail = { subject: string; text: string; html: string };
type Copy = { subject: string; text: string; title: string; paragraphs: string[]; button: EmailLink };
type P = GearEmailParams & { from: string; to: string; adminUrl: string; memberUrl: string };

// 2026-12-20 → 20/12/2026 (how dates are written in Catalan and Spanish).
const day = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const copy: Record<GearEmailLang, Record<GearEmailKind, (p: P) => Copy>> = {
  ca: {
    reserved: (p) => ({
      subject: `CAM 9B · Nova reserva de «${p.itemName}»`,
      title: 'Nova reserva de material',
      paragraphs: [`${p.personName} ha reservat ${p.qty} × «${p.itemName}» del ${p.from} al ${p.to}.`],
      button: { label: 'Veure les reserves', url: p.adminUrl },
      text: `${p.personName} ha reservat ${p.qty} × «${p.itemName}» del ${p.from} al ${p.to}.\n\nConsulta les reserves a ${p.adminUrl}`,
    }),
    incident: (p) => ({
      subject: `CAM 9B · Incidència amb «${p.itemName}»`,
      title: 'Incidència amb el material',
      paragraphs: [`${p.personName} ha retornat «${p.itemName}» amb aquesta incidència:`, p.incident ?? ''],
      button: { label: 'Veure el material', url: p.adminUrl },
      text: `${p.personName} ha retornat «${p.itemName}» amb aquesta incidència:\n\n${p.incident ?? ''}\n\nRevisa-ho a ${p.adminUrl}`,
    }),
    returned: (p) => ({
      subject: `CAM 9B · «${p.itemName}» retornat`,
      title: 'Material retornat',
      paragraphs: [`${p.personName} ha retornat ${p.qty} × «${p.itemName}» (reserva del ${p.from} al ${p.to}).`],
      button: { label: 'Veure el material', url: p.adminUrl },
      text: `${p.personName} ha retornat ${p.qty} × «${p.itemName}» (reserva del ${p.from} al ${p.to}).\n\nConsulta-ho a ${p.adminUrl}`,
    }),
    overdue: (p) => ({
      subject: `CAM 9B · Cal retornar «${p.itemName}»`,
      title: 'Cal retornar el material',
      paragraphs: [
        `Hola ${p.personName},`,
        `Havies de retornar ${p.qty} × «${p.itemName}» el ${p.to}. Si us plau, torna'l com més aviat millor: altres socis el poden necessitar.`,
        "Quan l'hagis retornat, marca-ho a les teves reserves.",
      ],
      button: { label: 'Les meves reserves', url: p.memberUrl },
      text: `Hola ${p.personName},\n\nHavies de retornar ${p.qty} × «${p.itemName}» el ${p.to}. Si us plau, torna'l com més aviat millor: altres socis el poden necessitar.\n\nQuan l'hagis retornat, marca-ho a ${p.memberUrl}`,
    }),
  },
  es: {
    reserved: (p) => ({
      subject: `CAM 9B · Nueva reserva de «${p.itemName}»`,
      title: 'Nueva reserva de material',
      paragraphs: [`${p.personName} ha reservado ${p.qty} × «${p.itemName}» del ${p.from} al ${p.to}.`],
      button: { label: 'Ver las reservas', url: p.adminUrl },
      text: `${p.personName} ha reservado ${p.qty} × «${p.itemName}» del ${p.from} al ${p.to}.\n\nConsulta las reservas en ${p.adminUrl}`,
    }),
    incident: (p) => ({
      subject: `CAM 9B · Incidencia con «${p.itemName}»`,
      title: 'Incidencia con el material',
      paragraphs: [`${p.personName} ha devuelto «${p.itemName}» con esta incidencia:`, p.incident ?? ''],
      button: { label: 'Ver el material', url: p.adminUrl },
      text: `${p.personName} ha devuelto «${p.itemName}» con esta incidencia:\n\n${p.incident ?? ''}\n\nRevísalo en ${p.adminUrl}`,
    }),
    returned: (p) => ({
      subject: `CAM 9B · «${p.itemName}» devuelto`,
      title: 'Material devuelto',
      paragraphs: [`${p.personName} ha devuelto ${p.qty} × «${p.itemName}» (reserva del ${p.from} al ${p.to}).`],
      button: { label: 'Ver el material', url: p.adminUrl },
      text: `${p.personName} ha devuelto ${p.qty} × «${p.itemName}» (reserva del ${p.from} al ${p.to}).\n\nConsúltalo en ${p.adminUrl}`,
    }),
    overdue: (p) => ({
      subject: `CAM 9B · Tienes que devolver «${p.itemName}»`,
      title: 'Tienes que devolver el material',
      paragraphs: [
        `Hola ${p.personName},`,
        `Tenías que devolver ${p.qty} × «${p.itemName}» el ${p.to}. Por favor, devuélvelo lo antes posible: otros socios lo pueden necesitar.`,
        'Cuando lo hayas devuelto, márcalo en tus reservas.',
      ],
      button: { label: 'Mis reservas', url: p.memberUrl },
      text: `Hola ${p.personName},\n\nTenías que devolver ${p.qty} × «${p.itemName}» el ${p.to}. Por favor, devuélvelo lo antes posible: otros socios lo pueden necesitar.\n\nCuando lo hayas devuelto, márcalo en ${p.memberUrl}`,
    }),
  },
};

/** The admins' subject naming the member: «CAM 9B · Adrian ha reservat «X»». */
const ACTOR_SUBJECT: Record<GearEmailLang, Partial<Record<GearEmailKind, (who: string, item: string) => string>>> = {
  ca: {
    reserved: (who, item) => `CAM 9B · ${who} ha reservat «${item}»`,
    incident: (who, item) => `CAM 9B · ${who} ha retornat «${item}» amb una incidència`,
    returned: (who, item) => `CAM 9B · ${who} ha retornat «${item}»`,
  },
  es: {
    reserved: (who, item) => `CAM 9B · ${who} ha reservado «${item}»`,
    incident: (who, item) => `CAM 9B · ${who} ha devuelto «${item}» con una incidencia`,
    returned: (who, item) => `CAM 9B · ${who} ha devuelto «${item}»`,
  },
};

export function buildGearEmail(kind: GearEmailKind, lang: GearEmailLang, data: GearEmailParams): Mail {
  const l: GearEmailLang = lang === 'es' ? 'es' : 'ca';
  const site = data.siteUrl.replace(/\/$/, '');
  const c = copy[l][kind]({
    ...data,
    from: day(data.pickupDate),
    to: day(data.returnDate),
    adminUrl: `${site}/admin/material`,
    memberUrl: `${site}/material`,
  });
  const html = renderEmail({ lang: l, title: c.title, paragraphs: c.paragraphs, button: c.button });
  const who = actorFirstName(data.personName, data.personEmail);
  const named = ACTOR_SUBJECT[l][kind];
  return { subject: who && named ? named(who, data.itemName) : c.subject, text: c.text, html };
}

// ---- A booking of several items (one notice for the whole «La teva reserva») ----

export type GearBookingLine = {
  itemName: string;
  qty: number;
  /** gear_items.photo_path: a site path (/seed/…), a full URL or a gear-photos upload. */
  photo?: string | null;
};

export type GearBookingParams = {
  siteUrl: string;
  /** Public base URL of the gear-photos bucket (…/storage/v1/object/public/gear-photos), for uploaded photos. */
  photoStorageUrl?: string;
  /** The member's profile name ('' when they have none). */
  personName: string;
  /** Only to name a member without a name: the part before the @, never the address. */
  personEmail?: string | null;
  /** YYYY-MM-DD */
  pickupDate: string;
  /** YYYY-MM-DD */
  returnDate: string;
  lines: GearBookingLine[];
};

const BOOKING_COPY = {
  ca: {
    named: (who: string, what: string) => `CAM 9B · ${who} ha reservat ${what}`,
    pieces: (n: number) => (n === 1 ? '1 peça de material' : `${n} peces de material`),
    unnamed: (n: number) => `CAM 9B · Nova reserva de material (${n === 1 ? '1 peça' : `${n} peces`})`,
    title: 'Nova reserva de material',
    someone: 'Algú',
    lead: (who: string, from: string, to: string) => `${who} ha reservat aquest material del ${from} al ${to}:`,
    button: 'Veure les reserves',
    see: (url: string) => `Consulta les reserves a ${url}`,
  },
  es: {
    named: (who: string, what: string) => `CAM 9B · ${who} ha reservado ${what}`,
    pieces: (n: number) => (n === 1 ? '1 pieza de material' : `${n} piezas de material`),
    unnamed: (n: number) => `CAM 9B · Nueva reserva de material (${n === 1 ? '1 pieza' : `${n} piezas`})`,
    title: 'Nueva reserva de material',
    someone: 'Alguien',
    lead: (who: string, from: string, to: string) => `${who} ha reservado este material del ${from} al ${to}:`,
    button: 'Ver las reservas',
    see: (url: string) => `Consulta las reservas en ${url}`,
  },
} as const;

/**
 * The admins' notice (email and push subject) for a booking of one or more items: who, for which
 * dates, and each item with its quantity and photo. Names the member by profile name; without one,
 * by the part of the email before the @ at most.
 */
export function buildGearBookingEmail(lang: GearEmailLang, data: GearBookingParams): Mail {
  const l: GearEmailLang = lang === 'es' ? 'es' : 'ca';
  const c = BOOKING_COPY[l];
  const site = data.siteUrl.replace(/\/$/, '');
  const adminUrl = `${site}/admin/material`;
  const total = data.lines.reduce((sum, line) => sum + line.qty, 0);
  const who = actorFirstName(data.personName, data.personEmail);
  const what = data.lines.length === 1 ? `«${data.lines[0].itemName}»` : c.pieces(total);
  const subject = who ? c.named(who, what) : c.unnamed(total);
  const name = data.personName.trim() || who || c.someone;
  const lead = c.lead(name, day(data.pickupDate), day(data.returnDate));
  const list = {
    items: data.lines.map((line) => ({
      name: line.itemName,
      aside: `×${line.qty}`,
      imageUrl: shopPhotoEmailUrl(line.photo, site, data.photoStorageUrl),
    })),
  };
  const lines = data.lines.map((line) => `${line.itemName} ×${line.qty}`).join('\n');
  const html = renderEmail({ lang: l, title: c.title, paragraphs: [lead, list], button: { label: c.button, url: adminUrl } });
  return { subject, text: `${lead}\n\n${lines}\n\n${c.see(adminUrl)}`, html };
}
