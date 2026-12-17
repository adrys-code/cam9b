import { formatCents } from '@/treasury/money';

import {
  catalogueFromRows,
  choiceOf,
  CLUB_PAYMENT,
  formYearFor,
  LICENCE_CODES,
  pricesFromRows,
  priceOf,
  type LicencePrices,
  type LicencePriceRow,
} from '../licences';

// The 2027 prices as the migration seeds them (licence_prices), and the totals printed on the club's 2027 form.
const PRICES_2027: LicencePrices = {
  feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
  fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
};
const PUBLISHED_2027 = {
  feec: { A: '96,05 €', B: '110,90 €', C: '165,20 €', D: '233,20 €', E: '1.218,15 €' },
  fedme: { A: '111,55 €', B: '126,40 €', C: '180,70 €', D: '248,70 €', E: '1.233,65 €' },
} as const;

const rowsOf = (year: number, prices: LicencePrices): LicencePriceRow[] =>
  (['feec', 'fedme'] as const).flatMap((federation) => LICENCE_CODES.map((code) => ({ year, federation, code, cents: prices[federation][code] })));

it('builds a year\'s catalogue from its club quota and its licence prices', () => {
  const c = catalogueFromRows(2027, 3000, rowsOf(2027, PRICES_2027));
  expect(c).toEqual({ year: 2027, clubFeeCents: 3000, licences: PRICES_2027 });
});

it('adds the 30 € club fee to each licence, matching the published totals', () => {
  const c = catalogueFromRows(2027, 3000, rowsOf(2027, PRICES_2027))!;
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
  const c = catalogueFromRows(2027, 3000, rowsOf(2027, PRICES_2027))!;
  expect(priceOf(c, null)).toEqual({ federationCents: 0, clubCents: 3000, totalCents: 3000 });
});

describe('no catalogue unless the year is complete', () => {
  it('without the club quota (year not opened in Tresoreria)', () => {
    expect(catalogueFromRows(2027, null, rowsOf(2027, PRICES_2027))).toBeNull();
    expect(catalogueFromRows(2027, undefined, rowsOf(2027, PRICES_2027))).toBeNull();
  });

  it('without every licence price', () => {
    expect(catalogueFromRows(2026, 2700, [])).toBeNull();
    expect(catalogueFromRows(2027, 3000, rowsOf(2027, PRICES_2027).slice(1))).toBeNull();
  });

  it('only counts the asked year\'s rows', () => {
    expect(catalogueFromRows(2028, 3000, rowsOf(2027, PRICES_2027))).toBeNull();
    expect(pricesFromRows([...rowsOf(2027, PRICES_2027), ...rowsOf(2028, { ...PRICES_2027, feec: { ...PRICES_2027.feec, A: 1 } })], 2028)?.feec.A).toBe(1);
  });

  it('ignores unknown federations and codes', () => {
    const rows = [...rowsOf(2027, PRICES_2027).slice(1), { year: 2027, federation: 'other', code: 'A', cents: 1 }];
    expect(pricesFromRows(rows, 2027)).toBeNull();
  });
});

it('never ships a made-up bank account', () => {
  expect(CLUB_PAYMENT.bankAccount).toBeNull();
});

it('reads stored columns as a choice', () => {
  expect(choiceOf('feec', 'B')).toEqual({ federation: 'feec', code: 'B' });
  expect(choiceOf(null, null)).toBeNull();
  expect(choiceOf('feec', null)).toBeNull();
  expect(choiceOf('other', 'A')).toBeNull();
  expect(choiceOf('fedme', 'Z')).toBeNull();
});

it('the form follows the year open in Tresoreria, else the newest priced year, else the given year', () => {
  expect(formYearFor(2027, [2027], 2026)).toBe(2027);
  expect(formYearFor(2028, [2027], 2026)).toBe(2028);
  expect(formYearFor(null, [2027, 2028], 2026)).toBe(2028);
  expect(formYearFor(null, [], 2026)).toBe(2026);
});
