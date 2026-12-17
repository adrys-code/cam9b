import { formatCents } from '@/treasury/money';

import { CATALOGUES, choiceOf, CURRENT_CATALOGUE, LICENCE_CODES, LICENCE_YEAR, priceOf } from '../licences';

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
