import { formatCents } from '@/treasury/money';

import { CATALOGUES, catalogueFor, choiceOf, CURRENT_CATALOGUE, formYearFor, LICENCE_CODES, LICENCE_YEAR, priceOf } from '../licences';

// The totals printed on the club's 2027 form.
const PUBLISHED_2027 = {
  feec: { A: '96,05 €', B: '110,90 €', C: '165,20 €', D: '233,20 €', E: '1.218,15 €' },
  fedme: { A: '111,55 €', B: '126,40 €', C: '180,70 €', D: '248,70 €', E: '1.233,65 €' },
} as const;

it('offers the newest catalogue (2027)', () => {
  expect(LICENCE_YEAR).toBe(2027);
  expect(CURRENT_CATALOGUE).toBe(CATALOGUES[2027]);
});

it('adds the 30 € club fee to each licence, matching the published totals', () => {
  const c = CATALOGUES[2027];
  expect(c.clubFeeCents).toBe(3000);
  for (const federation of ['feec', 'fedme'] as const) {
    for (const code of LICENCE_CODES) {
      const p = priceOf(c, { federation, code });
      expect(p.clubCents).toBe(3000);
      expect(p.federationCents + p.clubCents).toBe(p.totalCents);
      expect(formatCents(p.totalCents)).toBe(PUBLISHED_2027[federation][code]);
    }
  }
});

it('charges only the club fee without a licence', () => {
  expect(priceOf(CATALOGUES[2027], null)).toEqual({ federationCents: 0, clubCents: 3000, totalCents: 3000 });
});

it('never ships a made-up bank account', () => {
  expect(CATALOGUES[2027].bankAccount).toBeNull();
});

it('reads stored columns as a choice', () => {
  expect(choiceOf('feec', 'B')).toEqual({ federation: 'feec', code: 'B' });
  expect(choiceOf(null, null)).toBeNull();
  expect(choiceOf('feec', null)).toBeNull();
  expect(choiceOf('other', 'A')).toBeNull();
  expect(choiceOf('fedme', 'Z')).toBeNull();
});

describe('catalogueFor: a year without its own prices uses the newest earlier catalogue', () => {
  it('a catalogued year is itself', () => {
    expect(catalogueFor(2027)).toEqual(CATALOGUES[2027]);
  });

  it('a later year keeps its own year but takes the newest earlier prices', () => {
    const c = catalogueFor(2028)!;
    expect(c.year).toBe(2028);
    expect(c.pricesYear).toBe(2027);
    expect(c.licences).toEqual(CATALOGUES[2027].licences);
    expect(c.clubFeeCents).toBe(CATALOGUES[2027].clubFeeCents);
  });

  it('nothing before the first catalogue (2026 has no prices)', () => {
    expect(catalogueFor(2026)).toBeNull();
  });
});

it('the form follows the year open in Tresoreria, else the newest catalogue', () => {
  expect(formYearFor(2027)).toBe(2027);
  expect(formYearFor(2028)).toBe(2028);
  expect(formYearFor(null)).toBe(LICENCE_YEAR);
  // A year before any catalogue (no prices to offer): the newest catalogue's form.
  expect(formYearFor(2026)).toBe(LICENCE_YEAR);
});
