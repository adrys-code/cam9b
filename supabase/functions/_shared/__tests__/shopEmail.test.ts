import { pushTextFromSubject } from '../push';
import { buildShopEmail, shopNoticeRoute, type ShopEmailData, type ShopEmailKind } from '../shopEmail';

const DATA: ShopEmailData = {
  orderNumber: 7,
  buyerName: 'Adrian Rebollo',
  lines: [
    { productName: 'Polar CAM 9B', model: 'Home', colorName: 'Gris marí', size: 'M', quantity: 1, unitPriceCents: 3500, photo: '/productes/producte_polar_3.jpg' },
    { productName: 'Buf Rocobloc', model: '', colorName: '', size: '', quantity: 2, unitPriceCents: 800, photo: null },
  ],
  buyerEmail: 'adrian@example.com',
  photoStorageUrl: 'https://abc.supabase.co/storage/v1/object/public/shop-photos',
  totalCents: 5100,
  pickupPlace: 'La Masia de la Guineueta',
  pickupHours: 'Dimecres de 19 a 21 h',
  leadTime: 'unes 3–4 setmanes',
};
const SITE = 'https://cam9b.pages.dev/';
const KINDS: ShopEmailKind[] = ['paid_buyer', 'paid_admin', 'ready', 'picked_up'];

it('«Comanda rebuda» lists what was paid, the total and the lead time', () => {
  const m = buildShopEmail('paid_buyer', 'ca', DATA, SITE);
  expect(m.subject).toBe('CAM 9B · Comanda rebuda #B-0007');
  expect(m.text).toContain('Hola Adrian,');
  expect(m.text).toContain('Polar CAM 9B · Home · Gris marí · M — 35,00 €');
  expect(m.text).toContain('Buf Rocobloc ×2 — 16,00 €');
  expect(m.text).toContain('Total: 51,00 €');
  expect(m.text).toContain('unes 3–4 setmanes');
  expect(m.text).toContain('Veure les comandes: https://cam9b.pages.dev/profile/comandes');
  expect(m.html).toContain('Comanda rebuda #B-0007');
});

it('lists the handling fee before the total when the order had one, so the lines add up', () => {
  const withFee = { ...DATA, handlingCents: 500, totalCents: 5600 };
  const ca = buildShopEmail('paid_buyer', 'ca', withFee, SITE);
  expect(ca.text).toContain('Buf Rocobloc ×2 — 16,00 €\nDespeses de gestió — 5,00 €\nTotal: 56,00 €');
  expect(ca.html).toContain('Despeses de gestió');
  expect(buildShopEmail('paid_buyer', 'es', withFee, SITE).text).toContain('Gastos de gestión — 5,00 €\nTotal: 56,00 €');
  // Lists with quantities only (pickup notices) do not show it.
  expect(buildShopEmail('ready', 'ca', withFee, SITE).text).not.toContain('Despeses de gestió');
  expect(buildShopEmail('paid_buyer', 'ca', DATA, SITE).text).not.toContain('Despeses de gestió');
});

it('«Nova comanda» goes to the admins with the link to Admin › Botiga', () => {
  const m = buildShopEmail('paid_admin', 'ca', DATA, SITE);
  expect(m.subject).toBe('CAM 9B · Adrian · Nova comanda #B-0007 · 51,00 €');
  expect(m.text).toContain('Adrian Rebollo ha fet una comanda de 51,00 €.');
  expect(m.text).toContain('Buf Rocobloc — 2');
  expect(m.text).toContain('https://cam9b.pages.dev/admin/botiga');
  expect(shopNoticeRoute('paid_admin')).toBe('/admin/botiga');
});

it('«Ja pots recollir» says where and when', () => {
  const m = buildShopEmail('ready', 'ca', DATA, SITE);
  expect(m.subject).toBe('CAM 9B · Ja pots recollir la comanda #B-0007');
  expect(m.text).toContain('La Masia de la Guineueta');
  expect(m.text).toContain('Dimecres de 19 a 21 h');
  expect(shopNoticeRoute('ready')).toBe('/profile/comandes');
});

it('speaks Spanish to Spanish speakers and Catalan otherwise', () => {
  expect(buildShopEmail('picked_up', 'es', DATA, SITE).subject).toBe('CAM 9B · Pedido recogido. ¡Gracias!');
  expect(buildShopEmail('picked_up', null, DATA, SITE).subject).toBe('CAM 9B · Comanda recollida. Gràcies!');
  expect(buildShopEmail('paid_buyer', 'es', DATA, SITE).text).toContain('Se hace por encargo');
});

it('never names the payment provider', () => {
  for (const kind of KINDS) {
    for (const lang of ['ca', 'es']) {
      const m = buildShopEmail(kind, lang, DATA, SITE);
      expect(`${m.subject}\n${m.text}`).not.toMatch(/stripe|sepa/i);
    }
  }
});

describe('the buyer is named in the admins\' «Nova comanda»', () => {
  it('by first name, in both languages, and the push says the same', () => {
    expect(buildShopEmail('paid_admin', 'es', DATA, SITE).subject).toBe('CAM 9B · Adrian · Nuevo pedido #B-0007 · 51,00 €');
    expect(pushTextFromSubject(buildShopEmail('paid_admin', 'ca', DATA, SITE).subject)).toEqual({
      title: 'CAM 9B',
      body: 'Adrian · Nova comanda #B-0007 · 51,00 €',
    });
  });

  it('by the part of the email before the @ when there is no name', () => {
    expect(buildShopEmail('paid_admin', 'ca', { ...DATA, buyerName: ' ' }, SITE).subject).toBe('CAM 9B · adrian · Nova comanda #B-0007 · 51,00 €');
  });

  it('not at all when there is neither', () => {
    const anon = { ...DATA, buyerName: '', buyerEmail: null };
    expect(buildShopEmail('paid_admin', 'ca', anon, SITE).subject).toBe('CAM 9B · Nova comanda #B-0007 · 51,00 €');
    expect(buildShopEmail('paid_admin', 'es', anon, SITE).subject).toBe('CAM 9B · Nuevo pedido #B-0007 · 51,00 €');
  });
});

describe('order lines with their photo', () => {
  const imgs = (html: string) => html.match(/<img [^>]*>/g)?.filter((t) => !t.includes('logo.png')) ?? [];

  it.each(KINDS)('%s shows a 64 px thumbnail of each line that has a photo, alt = product name', (kind) => {
    const html = buildShopEmail(kind, 'ca', DATA, SITE).html;
    const thumbs = imgs(html);
    expect(thumbs).toHaveLength(1);
    expect(thumbs[0]).toContain('src="https://cam9b.pages.dev/productes/producte_polar_3.jpg"');
    expect(thumbs[0]).toContain('width="64"');
    expect(thumbs[0]).toContain('height="64"');
    expect(thumbs[0]).toContain('alt="Polar CAM 9B"');
    // The line without a photo is still listed, without an image.
    expect(html).toContain('Buf Rocobloc');
  });

  it('builds the address of an admin upload from the public bucket, and of a full URL as is', () => {
    const lines = [
      { ...DATA.lines[0], photo: 'polar/abc.jpg' },
      { ...DATA.lines[1], photo: 'https://cdn.example.com/buf.jpg' },
    ];
    const thumbs = imgs(buildShopEmail('paid_buyer', 'ca', { ...DATA, lines }, SITE).html);
    expect(thumbs[0]).toContain('src="https://abc.supabase.co/storage/v1/object/public/shop-photos/polar/abc.jpg"');
    expect(thumbs[1]).toContain('src="https://cdn.example.com/buf.jpg"');
  });

  it('shows no image for an upload when the bucket address is unknown', () => {
    const lines = [{ ...DATA.lines[0], photo: 'polar/abc.jpg' }];
    expect(imgs(buildShopEmail('paid_buyer', 'ca', { ...DATA, lines, photoStorageUrl: undefined }, SITE).html)).toHaveLength(0);
  });

  it('escapes product names in the HTML', () => {
    const lines = [{ ...DATA.lines[0], productName: 'Polar <b>"9B"</b>' }];
    const html = buildShopEmail('paid_buyer', 'ca', { ...DATA, lines }, SITE).html;
    expect(html).toContain('alt="Polar &lt;b&gt;&quot;9B&quot;&lt;/b&gt;"');
    expect(html).not.toContain('<b>"9B"</b>');
  });

  it('keeps the plain-text lines of «Comanda rebuda» and «Nova comanda» as they were', () => {
    const buyer = buildShopEmail('paid_buyer', 'ca', DATA, SITE).text;
    expect(buyer).toContain('Polar CAM 9B · Home · Gris marí · M — 35,00 €\nBuf Rocobloc ×2 — 16,00 €\nTotal: 51,00 €');
    expect(buildShopEmail('paid_admin', 'ca', DATA, SITE).text).toContain('Polar CAM 9B · Home · Gris marí · M — 1\nBuf Rocobloc — 2');
  });

  it('«Ja pots recollir» and «Comanda recollida» now list what was ordered, with quantities', () => {
    for (const kind of ['ready', 'picked_up'] as const) {
      for (const lang of ['ca', 'es']) {
        const m = buildShopEmail(kind, lang, DATA, SITE);
        expect(m.text).toContain('Buf Rocobloc — 2');
        expect(m.html).toContain('Polar CAM 9B');
        expect(m.html).toContain('×2');
      }
    }
  });
});

it('the button says «Veure les comandes» / «Ver los pedidos», like the app', () => {
  for (const kind of ['paid_buyer', 'ready', 'picked_up'] as const) {
    expect(buildShopEmail(kind, 'ca', DATA, SITE).text).toContain('Veure les comandes: ');
    expect(buildShopEmail(kind, 'es', DATA, SITE).text).toContain('Ver los pedidos: ');
    for (const lang of ['ca', 'es']) {
      const m = buildShopEmail(kind, lang, DATA, SITE);
      expect(`${m.text}${m.html}`).not.toMatch(/meves comandes|mis pedidos/i);
    }
  }
});
