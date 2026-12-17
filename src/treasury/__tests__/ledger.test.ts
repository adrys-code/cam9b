import {
  buildEntries,
  CATEGORIES,
  MANUAL_CATEGORIES,
  treasuryStartYear,
  treasuryYears,
  yearSummary,
  type FeePayment,
  type Movement,
} from '../ledger';

let seq = 0;
function mv(date: string, kind: Movement['kind'], amountCents: number, category: Movement['category'] = 'other'): Movement {
  seq += 1;
  return {
    id: `m${seq}`,
    date,
    kind,
    amountCents,
    concept: `Moviment ${seq}`,
    category,
    eventId: null,
    eventTitle: null,
    notes: '',
    receiptPath: null,
    updatedAt: `${date}T10:00:00Z`,
    updatedBy: null,
  };
}

let paid = 0;
/** A fee income line (the amount already summed; `_payments` only documents how it was built). */
const fee = (date: string, feeYear: number, _payments: number, amountCents: number | null): FeePayment => ({
  date,
  feeYear,
  amountCents,
  member: { id: `u${++paid}`, name: `Soci ${paid}`, avatarPath: null },
});

describe('categories', () => {
  it('keeps member fees out of the categories an admin can pick (they come from the fee records)', () => {
    expect(CATEGORIES).toContain('fees');
    expect(MANUAL_CATEGORIES).not.toContain('fees');
    expect(MANUAL_CATEGORIES).toEqual(expect.arrayContaining(['events', 'material', 'outings', 'insurance', 'other']));
  });
  it('keeps Botiga sales out of them too (they come from the paid orders)', () => {
    expect(CATEGORIES).toContain('shop');
    expect(MANUAL_CATEGORIES).not.toContain('shop');
  });
});

describe('buildEntries', () => {
  it('merges manual movements and fee payments, oldest first', () => {
    const entries = buildEntries(
      [mv('2026-03-10', 'expense', 2000, 'material'), mv('2026-01-05', 'income', 50000, 'events')],
      [fee('2026-02-01', 2026, 3, 12000)],
    );
    expect(entries.map((e) => [e.date, e.source, e.kind, e.amountCents, e.category])).toEqual([
      ['2026-01-05', 'manual', 'income', 50000, 'events'],
      ['2026-02-01', 'fees', 'income', 12000, 'fees'],
      ['2026-03-10', 'manual', 'expense', 2000, 'material'],
    ]);
  });
  it('counts a fee year with no amount set as 0 and flags it', () => {
    const [entry] = buildEntries([], [fee('2026-02-01', 2027, 2, null)]);
    expect(entry.amountCents).toBe(0);
    expect(entry.source === 'fees' && entry.fee.missingAmount).toBe(true);
  });
  it('adds the Botiga\'s paid orders as income in «Botiga»', () => {
    const entries = buildEntries([mv('2026-12-01', 'income', 1)], [], [{ date: '2026-12-17', orderId: 'o7', orderNumber: 7, buyerName: 'Anna', amountCents: 5100 }]);
    expect(entries.map((e) => [e.date, e.source, e.kind, e.amountCents, e.category, e.key])).toEqual([
      ['2026-12-01', 'manual', 'income', 1, 'other', expect.any(String)],
      ['2026-12-17', 'shop', 'income', 5100, 'shop', 's:o7'],
    ]);
  });
  it('gives every entry a unique key', () => {
    const entries = buildEntries([mv('2026-01-01', 'income', 1)], [fee('2026-01-01', 2026, 1, 100), fee('2026-01-01', 2027, 1, 100)]);
    expect(new Set(entries.map((e) => e.key)).size).toBe(3);
  });
});

describe('treasuryStartYear', () => {
  it('is the configured start year when there is one', () => {
    expect(treasuryStartYear({ year: 2025, openingCents: 0 }, [], 2026)).toBe(2025);
  });
  it('otherwise is the year of the oldest entry, or the current year', () => {
    expect(treasuryStartYear(null, buildEntries([mv('2024-06-01', 'income', 1)], []), 2026)).toBe(2024);
    expect(treasuryStartYear(null, [], 2026)).toBe(2026);
  });
});

describe('treasuryYears', () => {
  it('lists every year from the start to the current (or latest entry) year', () => {
    expect(treasuryYears(2024, [], 2026)).toEqual([2024, 2025, 2026]);
    expect(treasuryYears(2026, buildEntries([mv('2027-01-02', 'expense', 1)], []), 2026)).toEqual([2026, 2027]);
  });

  it('reaches every fiscal year already initialised, future ones included', () => {
    expect(treasuryYears(2025, [], 2026, [2026, 2027])).toEqual([2025, 2026, 2027]);
  });
});

describe('yearSummary', () => {
  const start = { year: 2025, openingCents: 100000 }; // 1.000 € in the box when the treasury started
  const movements = [
    mv('2025-02-10', 'income', 50000, 'events'), // Rocobloc 2025
    mv('2025-05-03', 'expense', 30000, 'material'),
    mv('2025-05-20', 'expense', 1050, 'outings'),
    mv('2026-01-15', 'expense', 20000, 'insurance'),
    mv('2026-06-14', 'income', 50000, 'events'), // Rocobloc 2026
    mv('2026-06-14', 'expense', 12345, 'events'),
    mv('2027-03-01', 'expense', 999, 'other'),
  ];
  const fees = [
    fee('2025-01-20', 2025, 10, 400000), // 10 × 40 €
    fee('2025-12-28', 2026, 2, 90000), // paid in 2025 for 2026: counts in 2026, on 1 January
    fee('2026-02-02', 2026, 5, 225000), // 5 × 45 €
  ];
  const entries = buildEntries(movements, fees);

  it('starts the first year at the configured opening balance', () => {
    const y = yearSummary(2025, start, entries);
    expect(y.openingCents).toBe(100000);
    expect(y.incomeCents).toBe(50000 + 400000);
    expect(y.expenseCents).toBe(30000 + 1050);
    expect(y.closingCents).toBe(100000 + 450000 - 31050);
  });

  it('carries the closing balance of one year over as the next year\'s opening balance', () => {
    const y2025 = yearSummary(2025, start, entries);
    const y2026 = yearSummary(2026, start, entries);
    const y2027 = yearSummary(2027, start, entries);
    expect(y2026.openingCents).toBe(y2025.closingCents);
    expect(y2027.openingCents).toBe(y2026.closingCents);
    expect(y2026.incomeCents).toBe(90000 + 50000 + 225000);
    expect(y2026.expenseCents).toBe(20000 + 12345);
    expect(y2027.closingCents).toBe(y2026.closingCents - 999);
  });

  it('carries over through a year without movements and into negative balances', () => {
    const e = buildEntries([mv('2024-03-01', 'expense', 5000), mv('2026-03-01', 'income', 1000)], []);
    const s = { year: 2024, openingCents: 2000 };
    expect(yearSummary(2024, s, e).closingCents).toBe(-3000);
    expect(yearSummary(2025, s, e)).toMatchObject({ openingCents: -3000, incomeCents: 0, expenseCents: 0, closingCents: -3000 });
    expect(yearSummary(2026, s, e)).toMatchObject({ openingCents: -3000, closingCents: -2000 });
  });

  it('starts at 0 when no opening balance has been set', () => {
    const y = yearSummary(2025, null, entries);
    expect(y.openingCents).toBe(0);
    expect(yearSummary(2026, null, entries).openingCents).toBe(y.closingCents);
  });

  it('ignores anything dated before the start year (it is part of the opening balance)', () => {
    const e = buildEntries([mv('2024-12-31', 'income', 99999)], [fee('2024-06-01', 2024, 3, 12000)]);
    const y = yearSummary(2025, { year: 2025, openingCents: 500 }, e);
    expect(y).toMatchObject({ openingCents: 500, incomeCents: 0, closingCents: 500 });
    expect(yearSummary(2024, { year: 2025, openingCents: 500 }, e).beforeStart).toBe(true);
  });

  it('lists only the year\'s entries, oldest first', () => {
    const y = yearSummary(2026, start, entries);
    expect(y.entries.map((e) => e.date)).toEqual(['2026-01-01', '2026-01-15', '2026-02-02', '2026-06-14', '2026-06-14']);
  });

  it('totals each category, fees included, in the fixed category order, skipping empty ones', () => {
    const y = yearSummary(2026, start, entries);
    expect(y.byCategory).toEqual([
      { category: 'fees', incomeCents: 90000 + 225000, expenseCents: 0 },
      { category: 'events', incomeCents: 50000, expenseCents: 12345 },
      { category: 'insurance', incomeCents: 0, expenseCents: 20000 },
    ]);
    const total = y.byCategory.reduce((s, c) => s + c.incomeCents - c.expenseCents, 0);
    expect(total).toBe(y.incomeCents - y.expenseCents);
  });

  it('builds the monthly cash flow with the running balance at each month end', () => {
    const y = yearSummary(2026, start, entries);
    expect(y.months).toHaveLength(12);
    expect(y.months[0]).toEqual({ month: 1, incomeCents: 90000, expenseCents: 20000, balanceCents: y.openingCents + 90000 - 20000 });
    expect(y.months[1]).toEqual({ month: 2, incomeCents: 225000, expenseCents: 0, balanceCents: y.openingCents + 90000 - 20000 + 225000 });
    expect(y.months[5]).toMatchObject({ month: 6, incomeCents: 50000, expenseCents: 12345 });
    expect(y.months[11].balanceCents).toBe(y.closingCents);
    expect(y.months[3]).toMatchObject({ incomeCents: 0, expenseCents: 0, balanceCents: y.months[2].balanceCents });
  });

  it('reports fee years whose amount is not set yet', () => {
    const e = buildEntries([], [fee('2026-01-10', 2026, 4, null), fee('2026-02-10', 2026, 1, null)]);
    expect(yearSummary(2026, null, e).feeYearsWithoutAmount).toEqual([2026]);
  });
});

describe('a member fee counts in the fiscal year it is for', () => {
  it('paid in advance (December for next year): in its year, on 1 January, keeping the real payment day', () => {
    const e = buildEntries([], [fee('2026-12-17', 2027, 1, 3000)]);
    expect(yearSummary(2026, null, e).incomeCents).toBe(0);
    const y = yearSummary(2027, null, e);
    expect(y.incomeCents).toBe(3000);
    expect(y.entries[0].date).toBe('2027-01-01');
    expect(y.entries[0].source === 'fees' && y.entries[0].fee.date).toBe('2026-12-17');
  });

  it('paid late (the next year): in its own year, on 31 December', () => {
    const e = buildEntries([], [fee('2027-02-03', 2026, 1, 2700)]);
    const y = yearSummary(2026, { year: 2026, openingCents: 0 }, e);
    expect(y.incomeCents).toBe(2700);
    expect(y.entries[0].date).toBe('2026-12-31');
    expect(yearSummary(2027, { year: 2026, openingCents: 0 }, e)).toMatchObject({ openingCents: 2700, incomeCents: 0 });
  });

  it('paid within its year: on the day it was paid', () => {
    const e = buildEntries([], [fee('2027-03-09', 2027, 1, 3000)]);
    expect(yearSummary(2027, null, e).entries[0].date).toBe('2027-03-09');
  });
});

describe('member fees are never counted twice', () => {
  it('a fee payment contributes exactly once, through the fee records', () => {
    // The only fee income source is FeePayments: manual movements cannot use the "fees" category.
    const e = buildEntries([mv('2026-01-10', 'income', 500, 'other')], [fee('2026-01-10', 2026, 1, 4000)]);
    const y = yearSummary(2026, null, e);
    expect(y.byCategory.find((c) => c.category === 'fees')?.incomeCents).toBe(4000);
    expect(y.incomeCents).toBe(4500);
  });
  it('a manual movement that claims the fees category is rejected', () => {
    const bad = { ...mv('2026-01-10', 'income', 4000), category: 'fees' } as unknown as Movement;
    expect(() => buildEntries([bad], [])).toThrow(/fees/);
  });
});
