import { initI18n } from '@/i18n';

import { buildEntries, yearSummary, type Movement } from '../ledger';
import { reportHtml } from '../report';
import { formatDay } from '../labels';

const base: Omit<Movement, 'id' | 'date' | 'kind' | 'amountCents' | 'concept' | 'category'> = {
  eventId: null,
  eventTitle: null,
  notes: '',
  receiptPath: null,
  updatedAt: '2026-01-01T00:00:00Z',
  updatedBy: null,
};

const movements: Movement[] = [
  { ...base, id: 'a', date: '2026-06-14', kind: 'income', amountCents: 50000, concept: 'Rocobloc <festa> & co', category: 'events', eventTitle: 'Rocobloc' },
  { ...base, id: 'b', date: '2026-03-02', kind: 'expense', amountCents: 12050, concept: 'Cordes', category: 'material' },
];
const fees = [
  { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u1', name: 'Adrian Rebollo', avatarPath: 'u1/a.jpg' } },
  { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u2', name: 'Anna <Sòcia>', avatarPath: null } },
  { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u3', name: 'Bet Soler', avatarPath: null } },
];

function build(lang: 'ca' | 'es' = 'ca') {
  const t = initI18n(lang).t;
  const summary = yearSummary(2026, { year: 2026, openingCents: 100000 }, buildEntries(movements, fees));
  return reportHtml({ summary, t, lang, generatedOn: '2026-12-15', fontFaceCss: '' });
}

it('is a standalone printable document titled with the club and year', () => {
  const html = build();
  expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
  expect(html).toContain('<title>CAM 9B · Tresoreria 2026</title>');
  expect(html).toContain('Centre d&#39;Activitats de Muntanya 9 Barris');
  expect(html).toContain('@media print');
  expect(html).toContain('@page');
});

it('shows the summary figures', () => {
  const html = build();
  expect(html).toContain('1.000,00 €'); // opening
  expect(html).toContain('620,00 €'); // income: 500 + 120
  expect(html).toContain('120,50 €'); // expenses
  expect(html).toContain('1.499,50 €'); // closing
});

it('breaks the year down by category, fees included', () => {
  const html = build();
  expect(html).toContain('Quotes de socis');
  expect(html).toContain('Esdeveniments i festes');
  expect(html).toContain('Material');
});

it('lists every movement in date order, with the running balance, escaping user text', () => {
  const html = build();
  const fee = html.indexOf('Quota soci 2026');
  const cordes = html.indexOf('Cordes');
  const roco = html.indexOf('Rocobloc &lt;festa&gt; &amp; co');
  expect(fee).toBeGreaterThan(-1);
  expect(cordes).toBeGreaterThan(fee);
  expect(roco).toBeGreaterThan(cordes);
  expect(html).not.toContain('<festa>');
  expect(html).toContain('1.120,00 €'); // after the fees
  expect(html).toContain('999,50 €'); // after the ropes
});

it('follows the language', () => {
  const html = build('es');
  expect(html).toContain('<title>CAM 9B · Tesorería 2026</title>');
  expect(html).toContain('Cuotas de socios');
  initI18n('ca');
});

it('starts every section after the summary on a new printed page', () => {
  const html = build();
  const print = html.slice(html.indexOf('@media print'), html.indexOf('</style>'));
  expect(print).toMatch(/section \+ section \{[^}]*break-before: page;/);
  // Summary, by category, monthly cash flow, movements: four sections, three page breaks.
  expect(html.match(/<section>/g)).toHaveLength(4);
});

it('can leave out the print toolbar (the PDF made on the phone)', () => {
  const t = initI18n('ca').t;
  const summary = yearSummary(2026, { year: 2026, openingCents: 100000 }, buildEntries(movements, fees));
  const html = reportHtml({ summary, t, lang: 'ca', generatedOn: '2026-12-15', fontFaceCss: '', toolbar: false });
  expect(html).not.toContain('id="print"');
  expect(build()).toContain('id="print"');
});

it('names who paid each fee, one line per payment, without photos', () => {
  const html = build();
  expect(html).toContain('Quota soci 2026 · Adrian Rebollo');
  expect(html).toContain('Quota soci 2026 · Anna &lt;Sòcia&gt;');
  expect(html).not.toContain('<img');
  expect(html).not.toContain('u1/a.jpg');
});

it('dates a fee paid in advance with the day it was paid, inside the year it is for', () => {
  const t = initI18n('ca').t;
  const early = [{ date: '2025-12-20', feeYear: 2026, amountCents: 4000, member: { id: 'u9', name: 'Avançada', avatarPath: null } }];
  const summary = yearSummary(2026, { year: 2026, openingCents: 0 }, buildEntries([], early));
  const html = reportHtml({ summary, t, lang: 'ca', generatedOn: '2026-12-15', fontFaceCss: '' });
  expect(html).toContain(`<td class="date">${formatDay('2025-12-20')}</td>`);
  expect(html).toContain('40,00 €');
});
