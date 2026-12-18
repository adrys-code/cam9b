import type { MemberWithFee } from '@/membership/fees';
import type { Catalogue } from '@/membership/licences';

import type { FeePayment } from '../ledger';
import { ledgerCsv, licenceCollections, licenceLedger } from '../licenceLedger';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const member = (id: string, name: string, paid: boolean, role: MemberWithFee['role'] = 'member'): MemberWithFee =>
  ({ id, full_name: name, email: `${id}@test.cat`, role, fee_paid_on: paid ? '2027-01-10' : null }) as MemberWithFee;

/** 2027 as Tresoreria has it (getCatalogue). */
const CAT_2027: Catalogue = {
  year: 2027,
  clubFeeCents: 3000,
  licences: {
    feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
    fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
  },
};

const members = [member('a', 'Ada', true), member('b', 'Biel', false), member('c', 'Cesc', false, 'admin'), member('d', 'Dani', false), member('u', 'Usuari', false, 'user')];
const licences = [
  { userId: 'a', federation: 'feec', code: 'B' },
  { userId: 'b', federation: null, code: null },
  { userId: 'c', federation: 'fedme', code: 'A' },
];

it('splits what each soci owes into federation part and club fee, with totals', () => {
  const l = licenceLedger(2027, members, licences, CAT_2027);
  expect(l.hasPrices).toBe(true);
  expect(l.rows.map((r) => [r.name, r.federationCents, r.clubCents, r.totalCents, r.paid])).toEqual([
    ['Ada', 8090, 3000, 11090, true],
    ['Biel', 0, 3000, 3000, false],
    ['Cesc', 8155, 3000, 11155, false],
    // No licence chosen yet: still owes the club fee.
    ['Dani', 0, 3000, 3000, false],
  ]);
  expect(l.totals).toEqual({
    members: 4,
    undecided: 1,
    clubCents: 12000,
    federationCents: { feec: 8090, fedme: 8155 },
    totalCents: 28245,
    paidCents: 11090,
  });
});

it('has no amounts for a year with neither licence prices nor a club fee', () => {
  const l = licenceLedger(2026, members, [], null);
  expect(l.hasPrices).toBe(false);
  expect(l.totals.totalCents).toBe(0);
});

it('a year with only the club fee (no licence prices, nobody chose): the fee counts, paid ones in «Ja pagat»', () => {
  // 2026: 27 € in Quotes, no licence prices; Ada ticked as paid.
  const l = licenceLedger(2026, members, [], null, 2700);
  expect(l.rows.map((r) => [r.name, r.clubCents, r.totalCents, r.paid])).toEqual([
    ['Ada', 2700, 2700, true],
    ['Biel', 2700, 2700, false],
    ['Cesc', 2700, 2700, false],
    ['Dani', 2700, 2700, false],
  ]);
  expect(l.totals).toMatchObject({ clubCents: 10800, totalCents: 10800, paidCents: 2700, undecided: 4 });
});

it('exports a CSV with the totals last', () => {
  const csv = ledgerCsv(licenceLedger(2027, members, licences, CAT_2027), {
    header: ['Soci', 'Llicència', 'Part federació', 'Quota CAM9B', 'Total', 'Pagat'],
    clubOnly: 'Només quota',
    undecided: 'Sense triar',
    yes: 'sí',
    no: 'no',
    total: 'Total',
  });
  const lines = csv.slice(1).trim().split('\r\n');
  expect(lines[1]).toBe('Ada;FEEC B;80,90;30,00;110,90;sí');
  expect(lines[2]).toBe('Biel;Només quota;0,00;30,00;30,00;no');
  expect(lines[4]).toBe('Dani;Sense triar;0,00;30,00;30,00;no');
  expect(lines[5]).toBe('Total;;162,45;120,00;282,45;110,90');
});

describe('licenceCollections', () => {
  const fee = (id: string, feeYear: number, licence: FeePayment['licence']): FeePayment => ({
    date: '2027-01-10',
    feeYear,
    amountCents: 3000,
    member: { id, name: id, avatarPath: null },
    viaStripe: true,
    licence,
  });

  it('adds up the licence parts collected online for a year, per federation and code, owed to each federation', () => {
    const c = licenceCollections(2027, [
      fee('a', 2027, { federation: 'feec', code: 'B', cents: 8090 }),
      fee('b', 2027, { federation: 'feec', code: 'B', cents: 8090 }),
      fee('c', 2027, { federation: 'fedme', code: 'A', cents: 8155 }),
      fee('d', 2027, { federation: 'feec', code: 'A', cents: 6605 }),
      fee('e', 2027, null),
      fee('f', 2026, { federation: 'feec', code: 'B', cents: 7000 }),
      { ...fee('g', 2027, null), viaStripe: false },
    ]);
    expect(c.lines).toEqual([
      { federation: 'feec', code: 'A', count: 1, cents: 6605 },
      { federation: 'feec', code: 'B', count: 2, cents: 16180 },
      { federation: 'fedme', code: 'A', count: 1, cents: 8155 },
    ]);
    expect(c.owed).toEqual({ feec: 22785, fedme: 8155 });
    expect(c.totalCents).toBe(22785 + 8155);
    expect([...c.memberIds].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('is empty without online licences', () => {
    expect(licenceCollections(2027, [])).toEqual({ year: 2027, lines: [], owed: { feec: 0, fedme: 0 }, totalCents: 0, memberIds: new Set() });
  });
});
