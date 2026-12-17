import { buildGearBookingEmail, buildGearEmail, type GearEmailKind } from '../gearEmail';

const base = {
  siteUrl: 'https://cam9b.pages.dev/',
  itemName: 'Corda 60 m',
  personName: 'Ada Lovelace',
  qty: 2,
  pickupDate: '2026-12-20',
  returnDate: '2026-12-22',
  incident: 'Un tros pelat a 10 m del cap',
};
const kinds: GearEmailKind[] = ['reserved', 'incident', 'overdue', 'returned'];

describe('buildGearEmail', () => {
  it('tells the admins who returned what', () => {
    const ca = buildGearEmail('returned', 'ca', base);
    expect(ca.subject).toBe('CAM 9B · Ada ha retornat «Corda 60 m»');
    expect(ca.text).toContain('Ada Lovelace ha retornat 2 × «Corda 60 m»');
    expect(ca.text).toContain('https://cam9b.pages.dev/admin/material');
    expect(buildGearEmail('returned', 'es', base).text).toContain('Ada Lovelace ha devuelto 2 × «Corda 60 m»');
  });

  it('names the member in the admins\' subject (and so in the push), by first name', () => {
    const subject = (k: GearEmailKind, lang: 'ca' | 'es', over = {}) => buildGearEmail(k, lang, { ...base, ...over }).subject;
    expect(subject('reserved', 'ca')).toBe('CAM 9B · Ada ha reservat «Corda 60 m»');
    expect(subject('reserved', 'es')).toBe('CAM 9B · Ada ha reservado «Corda 60 m»');
    expect(subject('incident', 'ca')).toBe('CAM 9B · Ada ha retornat «Corda 60 m» amb una incidència');
    expect(subject('incident', 'es')).toBe('CAM 9B · Ada ha devuelto «Corda 60 m» con una incidencia');
    expect(subject('returned', 'ca')).toBe('CAM 9B · Ada ha retornat «Corda 60 m»');
    expect(subject('returned', 'es')).toBe('CAM 9B · Ada ha devuelto «Corda 60 m»');
    // No name: the part of the email before the @; nothing at all: today's subjects.
    expect(subject('reserved', 'ca', { personName: '', personEmail: 'ada.l@example.com' })).toBe('CAM 9B · ada.l ha reservat «Corda 60 m»');
    expect(subject('reserved', 'ca', { personName: '', personEmail: null })).toBe('CAM 9B · Nova reserva de «Corda 60 m»');
    expect(subject('incident', 'es', { personName: '' })).toBe('CAM 9B · Incidencia con «Corda 60 m»');
    expect(subject('returned', 'ca', { personName: '' })).toBe('CAM 9B · «Corda 60 m» retornat');
  });

  it('does not name the member in their own overdue reminder subject', () => {
    expect(buildGearEmail('overdue', 'ca', base).subject).toBe('CAM 9B · Cal retornar «Corda 60 m»');
  });

  it('tells the admins who reserved what, how many and for which dates', () => {
    const m = buildGearEmail('reserved', 'ca', base);
    expect(m.text).toContain('Ada Lovelace');
    expect(m.text).toContain('Corda 60 m');
    expect(m.text).toContain('2');
    expect(m.text).toContain('20/12/2026');
    expect(m.text).toContain('22/12/2026');
    expect(m.text).toContain('https://cam9b.pages.dev/admin/material');
  });

  it('tells the admins about an incident with the item, the member and the text', () => {
    const m = buildGearEmail('incident', 'es', base);
    expect(m.text).toContain('Corda 60 m');
    expect(m.text).toContain('Ada Lovelace');
    expect(m.text).toContain('Un tros pelat a 10 m del cap');
    expect(m.text).toContain('https://cam9b.pages.dev/admin/material');
  });

  it('asks the member to return overdue gear, with the return date and their page', () => {
    const m = buildGearEmail('overdue', 'ca', base);
    expect(m.text).toContain('Corda 60 m');
    expect(m.text).toContain('22/12/2026');
    expect(m.text).toContain('https://cam9b.pages.dev/material');
    expect(m.text).not.toContain('/admin/material');
  });

  it('uses a different subject for each kind, with the club and the item', () => {
    for (const lang of ['ca', 'es'] as const) {
      const subjects = kinds.map((k) => buildGearEmail(k, lang, base).subject);
      expect(new Set(subjects).size).toBe(kinds.length);
      for (const s of subjects) {
        expect(s).toContain('CAM 9B');
        expect(s).toContain('Corda 60 m');
      }
    }
  });

  it('has every kind in both languages', () => {
    for (const k of kinds) {
      expect(buildGearEmail(k, 'ca', base).subject).not.toBe(buildGearEmail(k, 'es', base).subject);
      expect(buildGearEmail(k, 'ca', base).text).not.toBe(buildGearEmail(k, 'es', base).text);
    }
  });

  it('falls back to Catalan for an unknown language', () => {
    const m = buildGearEmail('overdue', 'en' as never, base);
    expect(m.text).toBe(buildGearEmail('overdue', 'ca', base).text);
  });
});

describe('buildGearEmail html', () => {
  it('links admin notices to /admin/material and the reminder to /material', () => {
    for (const lang of ['ca', 'es'] as const) {
      expect(buildGearEmail('reserved', lang, base).html).toMatch(/<a href="https:\/\/cam9b\.pages\.dev\/admin\/material"/);
      expect(buildGearEmail('incident', lang, base).html).toMatch(/<a href="https:\/\/cam9b\.pages\.dev\/admin\/material"/);
      const overdue = buildGearEmail('overdue', lang, base).html;
      expect(overdue).toMatch(/<a href="https:\/\/cam9b\.pages\.dev\/material"/);
      expect(overdue).not.toContain('/admin/material');
    }
  });

  it('escapes the item name, the member name and the incident text', () => {
    const evil = {
      ...base,
      itemName: 'Piolet <script>alert(1)</script>',
      personName: 'Tom & Jerry',
      incident: 'Trencat <img src=x onerror=alert(1)>',
    };
    for (const k of kinds) {
      const m = buildGearEmail(k, 'ca', evil);
      expect(m.html).toContain('Piolet &lt;script&gt;');
      expect(m.html).not.toContain('<script>');
      expect(m.html).not.toContain('<img src=x');
    }
    expect(buildGearEmail('reserved', 'ca', evil).html).toContain('Tom &amp; Jerry');
    expect(buildGearEmail('incident', 'ca', evil).html).toContain('Tom &amp; Jerry');
    expect(buildGearEmail('incident', 'ca', evil).html).toContain('Trencat &lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('buildGearBookingEmail', () => {
  const booking = {
    siteUrl: 'https://cam9b.pages.dev/',
    photoStorageUrl: 'https://x.supabase.co/storage/v1/object/public/gear-photos',
    personName: 'Ada Lovelace',
    personEmail: 'ada.l@example.com',
    pickupDate: '2027-01-09',
    returnDate: '2027-01-11',
    lines: [
      { itemName: 'Casc', qty: 2, photo: 'u1/casc.jpg' },
      { itemName: 'Arnès', qty: 1, photo: '/seed/arnes.jpg' },
      { itemName: 'Cinta <exprés>', qty: 4, photo: null },
    ],
  };

  it('names the member by first name and counts the pieces in the subject', () => {
    expect(buildGearBookingEmail('ca', booking).subject).toBe('CAM 9B · Ada ha reservat 7 peces de material');
    expect(buildGearBookingEmail('es', booking).subject).toBe('CAM 9B · Ada ha reservado 7 piezas de material');
    // One line reads like the single-item notice.
    const one = { ...booking, lines: [booking.lines[0]] };
    expect(buildGearBookingEmail('ca', one).subject).toBe('CAM 9B · Ada ha reservat «Casc»');
    expect(buildGearBookingEmail('es', one).subject).toBe('CAM 9B · Ada ha reservado «Casc»');
  });

  it('never writes the member email: the part before the @ at most', () => {
    const noName = { ...booking, personName: '' };
    const ca = buildGearBookingEmail('ca', noName);
    expect(ca.subject).toBe('CAM 9B · ada.l ha reservat 7 peces de material');
    expect(ca.text).not.toContain('@');
    expect(ca.html).not.toContain('ada.l@example.com');
    expect(ca.text).toContain('ada.l ha reservat aquest material del 09/01/2027 al 11/01/2027:');
    const nobody = buildGearBookingEmail('ca', { ...noName, personEmail: null });
    expect(nobody.subject).toBe('CAM 9B · Nova reserva de material (7 peces)');
    expect(buildGearBookingEmail('es', { ...noName, personEmail: null }).subject).toBe('CAM 9B · Nueva reserva de material (7 piezas)');
  });

  it('lists every item with its quantity, in both languages', () => {
    const ca = buildGearBookingEmail('ca', booking);
    expect(ca.text).toContain('Ada Lovelace ha reservat aquest material del 09/01/2027 al 11/01/2027:');
    expect(ca.text).toContain('Casc ×2\nArnès ×1\nCinta <exprés> ×4');
    expect(ca.text).toContain('https://cam9b.pages.dev/admin/material');
    const es = buildGearBookingEmail('es', booking);
    expect(es.text).toContain('Ada Lovelace ha reservado este material del 09/01/2027 al 11/01/2027:');
    expect(es.html).toContain('Ver las reservas');
  });

  it('shows the item photos in the html, escaped', () => {
    const { html } = buildGearBookingEmail('ca', booking);
    expect(html).toContain('src="https://x.supabase.co/storage/v1/object/public/gear-photos/u1/casc.jpg"');
    expect(html).toContain('src="https://cam9b.pages.dev/seed/arnes.jpg"');
    expect(html).toContain('Cinta &lt;exprés&gt;');
    expect(html).not.toContain('<exprés>');
    expect(html).toContain('×4');
    expect(html).toContain('https://cam9b.pages.dev/admin/material');
  });

  it('falls back to Catalan for an unknown language', () => {
    expect(buildGearBookingEmail('fr' as 'ca', booking).subject).toBe('CAM 9B · Ada ha reservat 7 peces de material');
  });
});
