import { buildShopEmail, shopNoticeRoute, type ShopEmailData, type ShopEmailKind } from '../shopEmail';

const DATA: ShopEmailData = {
  orderNumber: 7,
  buyerName: 'Adrian Rebollo',
  lines: [
    { productName: 'Polar CAM 9B', model: 'Home', colorName: 'Gris marí', size: 'M', quantity: 1, unitPriceCents: 3500 },
    { productName: 'Buf Rocobloc', model: '', colorName: '', size: '', quantity: 2, unitPriceCents: 800 },
  ],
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
  expect(m.text).toContain('https://cam9b.pages.dev/profile/comandes');
  expect(m.html).toContain('Comanda rebuda #B-0007');
});

it('«Nova comanda» goes to the admins with the link to Admin › Botiga', () => {
  const m = buildShopEmail('paid_admin', 'ca', DATA, SITE);
  expect(m.subject).toBe('CAM 9B · Nova comanda #B-0007');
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
