import { MembershipError } from '../api';
import {
  eurosToCents,
  formatEuros,
  getCatalogue,
  getLicencePrices,
  getNewestPricedYear,
  madridDate,
  getMyFee,
  getOpenFeeYear,
  listFeeYears,
  listMembersWithFees,
  setFee,
  setFeeYear,
  setLicencePrices,
} from '../fees';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;

/** A chainable query builder that resolves to `result` at the end of the chain. */
function query(result: { data: unknown; error: unknown }) {
  const q: Record<string, jest.Mock> = {};
  for (const m of ['select', 'eq', 'order', 'limit']) q[m] = jest.fn(() => q);
  q.maybeSingle = jest.fn().mockResolvedValue(result);
  (q as unknown as { then: unknown }).then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return q;
}

beforeEach(() => jest.clearAllMocks());

it('lists members with their fee for a year', async () => {
  const rows = [{ id: 'u1', full_name: 'Anna', email: 'anna@test.cat', fee_paid_on: '2026-01-10', fee_note: '' }];
  rpc.mockResolvedValue({ data: rows, error: null });
  await expect(listMembersWithFees(2026)).resolves.toEqual(rows);
  expect(rpc).toHaveBeenCalledWith('admin_member_list', { p_year: 2026 });
});

it('marks a fee as paid with a date and note', async () => {
  rpc.mockResolvedValue({ error: null });
  await setFee('u1', 2027, true, { paidOn: '2027-01-05', note: 'Bizum' });
  expect(rpc).toHaveBeenCalledWith('set_fee', { p_user: 'u1', p_year: 2027, p_paid: true, p_paid_on: '2027-01-05', p_note: 'Bizum' });
});

it('unmarks a fee', async () => {
  rpc.mockResolvedValue({ error: null });
  await setFee('u1', 2027, false);
  expect(rpc).toHaveBeenCalledWith('set_fee', { p_user: 'u1', p_year: 2027, p_paid: false, p_paid_on: undefined, p_note: '' });
});

it('maps permission and membership errors', async () => {
  rpc.mockResolvedValue({ error: { code: '42501', message: 'not allowed' } });
  await expect(setFee('u1', 2026, true)).rejects.toEqual(new MembershipError('admin.errors.notAuthorized'));
  rpc.mockResolvedValue({ error: { code: 'P0001', message: 'not a member' } });
  await expect(setFee('u1', 2026, true)).rejects.toEqual(new MembershipError('membership.fees.errors.notMember'));
});

it('sets a year amount', async () => {
  rpc.mockResolvedValue({ error: null });
  await setFeeYear(2027, 4000);
  expect(rpc).toHaveBeenCalledWith('set_fee_year', { p_year: 2027, p_amount_cents: 4000 });
});

it('lists the fee years', async () => {
  const q = query({ data: [{ year: 2026, amount_cents: 4000 }], error: null });
  from.mockReturnValue(q);
  await expect(listFeeYears()).resolves.toEqual([{ year: 2026, amountCents: 4000 }]);
  expect(from).toHaveBeenCalledWith('membership_fee_years');
  expect(q.order).toHaveBeenCalledWith('year');
});

it('reads my own fee and the year amount', async () => {
  const fees = query({ data: { paid_on: '2026-01-10' }, error: null });
  const years = query({ data: { amount_cents: 4000 }, error: null });
  from.mockImplementation((table: string) => (table === 'membership_fees' ? fees : years));
  await expect(getMyFee('u1', 2026)).resolves.toEqual({ year: 2026, paidOn: '2026-01-10', amountCents: 4000 });
  expect(fees.eq).toHaveBeenCalledWith('user_id', 'u1');
  expect(fees.eq).toHaveBeenCalledWith('year', 2026);
});

it('reports an unpaid fee in a year without amount', async () => {
  from.mockReturnValue(query({ data: null, error: null }));
  await expect(getMyFee('u1', 2027)).resolves.toEqual({ year: 2027, paidOn: null, amountCents: null });
});

it('converts euros to cents', () => {
  expect(eurosToCents('40')).toBe(4000);
  expect(eurosToCents('35,50')).toBe(3550);
  expect(eurosToCents(' 12.5 ')).toBe(1250);
  expect(eurosToCents('')).toBeNull();
  expect(eurosToCents('abc')).toBeNull();
  expect(eurosToCents('-3')).toBeNull();
});

it('formats euros and Madrid dates', () => {
  expect(formatEuros(4000)).toBe('40 €');
  expect(formatEuros(3550)).toBe('35,50 €');
  expect(madridDate(Date.parse('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
});

describe('getOpenFeeYear (the year Tresoreria has opened)', () => {
  it('is the newest year with a fee amount', async () => {
    const q = query({ data: [{ year: 2028 }], error: null });
    from.mockReturnValue(q);
    await expect(getOpenFeeYear()).resolves.toBe(2028);
    expect(from).toHaveBeenCalledWith('membership_fee_years');
    expect(q.order).toHaveBeenCalledWith('year', { ascending: false });
    expect(q.limit).toHaveBeenCalledWith(1);
  });

  it('is null when no year has been opened', async () => {
    from.mockReturnValue(query({ data: [], error: null }));
    await expect(getOpenFeeYear()).resolves.toBeNull();
  });
});

describe('the year\'s catalogue, from Tresoreria', () => {
  const prices = {
    feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
    fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
  };
  const rows = (['feec', 'fedme'] as const).flatMap((federation) =>
    (['A', 'B', 'C', 'D', 'E'] as const).map((code) => ({ year: 2027, federation, code, cents: prices[federation][code] })),
  );

  it('the club quota is the year\'s fee amount; the licence prices come from licence_prices', async () => {
    const fee = query({ data: { amount_cents: 3000 }, error: null });
    const lp = query({ data: rows, error: null });
    from.mockImplementation((table: string) => (table === 'membership_fee_years' ? fee : lp));
    await expect(getCatalogue(2027)).resolves.toEqual({ year: 2027, clubFeeCents: 3000, licences: prices });
    expect(fee.eq).toHaveBeenCalledWith('year', 2027);
    expect(lp.eq).toHaveBeenCalledWith('year', 2027);
  });

  it('no catalogue while the year is not open or has no prices', async () => {
    from.mockImplementation((table: string) => (table === 'membership_fee_years' ? query({ data: null, error: null }) : query({ data: rows, error: null })));
    await expect(getCatalogue(2027)).resolves.toBeNull();
    from.mockImplementation((table: string) => (table === 'membership_fee_years' ? query({ data: { amount_cents: 2700 }, error: null }) : query({ data: [], error: null })));
    await expect(getCatalogue(2026)).resolves.toBeNull();
  });

  it('reads and sets a year\'s licence prices', async () => {
    from.mockReturnValue(query({ data: rows, error: null }));
    await expect(getLicencePrices(2027)).resolves.toEqual(prices);
    rpc.mockResolvedValue({ error: null });
    await setLicencePrices(2028, prices);
    expect(rpc).toHaveBeenCalledWith('set_licence_prices', { p_year: 2028, p_prices: prices });
  });

  it('the newest year with prices', async () => {
    const q = query({ data: [{ year: 2027 }], error: null });
    from.mockReturnValue(q);
    await expect(getNewestPricedYear()).resolves.toBe(2027);
    expect(from).toHaveBeenCalledWith('licence_prices');
    expect(q.order).toHaveBeenCalledWith('year', { ascending: false });
    from.mockReturnValue(query({ data: [], error: null }));
    await expect(getNewestPricedYear()).resolves.toBeNull();
  });
});
