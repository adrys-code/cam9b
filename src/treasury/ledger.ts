import type { Federation, LicenceCode } from '@/membership/licences';

import { signedCents } from './money';

/**
 * The club's yearly treasury, computed from two sources:
 *  - manual movements (income and expenses an admin records), and
 *  - member fee payments, derived from the fee records (`membership_fees`): one line per payment.
 *    A fee counts in the fiscal year it is for: on the day it was paid when that falls in its year,
 *    else on 1 January (paid in advance) or 31 December (paid late). Fees are never typed in as
 *    movements, so they cannot be counted twice.
 *  - Botiga sales: one line per paid order (`shop_orders`), category «Botiga».
 * A fiscal year is a calendar year. Dates are 'YYYY-MM-DD' strings and are compared as text.
 */

export type MovementKind = 'income' | 'expense';

/** Categories, in display order. `fees` is only fed by the fee records and `shop` by the paid orders. */
export const CATEGORIES = ['fees', 'shop', 'events', 'material', 'outings', 'insurance', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
export const MANUAL_CATEGORIES = CATEGORIES.filter((c): c is Exclude<Category, 'fees' | 'shop'> => c !== 'fees' && c !== 'shop');
export type ManualCategory = (typeof MANUAL_CATEGORIES)[number];

export type Movement = {
  id: string;
  date: string;
  kind: MovementKind;
  amountCents: number;
  concept: string;
  category: ManualCategory;
  eventId: string | null;
  eventTitle: string | null;
  notes: string;
  receiptPath: string | null;
  updatedAt: string;
  /** Name of the admin who last changed it (null when unknown). */
  updatedBy: string | null;
};

/**
 * One member's fee payment, on the day it was paid. `amountCents` is the club's income: that year's
 * fee for a manual tick (null while the year has no amount), or for a Stripe payment the club quota
 * + handling fee actually charged. The licence part of a Stripe payment is not club income: it is
 * collected for the federation (FEEC/FEDME) and paid on to it (`licence`, see licenceCollections).
 */
export type FeePayment = {
  date: string;
  feeYear: number;
  amountCents: number | null;
  member: { id: string; name: string; avatarPath: string | null };
  /** Paid online (Stripe Checkout) rather than ticked by an admin. */
  viaStripe?: boolean;
  /** The handling fee charged online (included in amountCents), when known. */
  handlingCents?: number | null;
  /** The federation licence collected online with the fee (not in amountCents). */
  licence?: { federation: Federation; code: LicenceCode; cents: number } | null;
};

/** A paid Botiga order: the club's income on its payment day (Madrid). */
export type ShopSale = {
  date: string;
  orderId: string;
  orderNumber: number;
  buyerName: string;
  /** The buyer's profile photo, when they have one. */
  buyerAvatarPath?: string | null;
  amountCents: number;
};

/** Where the treasury starts: its first year and the cash on hand at 1 January of that year. */
export type TreasuryStart = { year: number; openingCents: number };

type EntryBase = { key: string; date: string; kind: MovementKind; amountCents: number; category: Category };
export type Entry =
  | (EntryBase & { source: 'manual'; movement: Movement })
  | (EntryBase & { source: 'fees'; fee: FeePayment & { missingAmount: boolean } })
  | (EntryBase & { source: 'shop'; sale: ShopSale });

export type CategoryTotal = { category: Category; incomeCents: number; expenseCents: number };
export type MonthFlow = { month: number; incomeCents: number; expenseCents: number; balanceCents: number };

export type YearSummary = {
  year: number;
  /** The year comes before the treasury's start: nothing is tracked for it. */
  beforeStart: boolean;
  openingCents: number;
  incomeCents: number;
  expenseCents: number;
  closingCents: number;
  byCategory: CategoryTotal[];
  months: MonthFlow[];
  entries: Entry[];
  feeYearsWithoutAmount: number[];
};

const yearOf = (date: string) => Number(date.slice(0, 4));

/** The day a fee is booked on: its payment day, moved into the fiscal year the fee is for. */
export function feeBookingDate(paidOn: string, feeYear: number): string {
  const paidYear = yearOf(paidOn);
  if (paidYear < feeYear) return `${feeYear}-01-01`;
  if (paidYear > feeYear) return `${feeYear}-12-31`;
  return paidOn;
}

/** The day to show for an entry: a fee shows the day it was really paid. */
export const entryShownDate = (e: Entry): string => (e.source === 'fees' ? e.fee.date : e.date);

/** Every movement, fee payment and Botiga sale as one list, oldest first. */
export function buildEntries(movements: Movement[], fees: FeePayment[], sales: ShopSale[] = []): Entry[] {
  const entries: Entry[] = [];
  for (const s of sales) {
    entries.push({ key: `s:${s.orderId}`, date: s.date, kind: 'income', amountCents: s.amountCents, category: 'shop', source: 'shop', sale: s });
  }
  for (const m of movements) {
    if ((m.category as Category) === 'fees') throw new Error('member fees come from the fee records, not from movements');
    entries.push({ key: `m:${m.id}`, date: m.date, kind: m.kind, amountCents: m.amountCents, category: m.category, source: 'manual', movement: m });
  }
  for (const f of fees) {
    entries.push({
      key: `f:${f.date}:${f.feeYear}:${f.member.id}`,
      date: feeBookingDate(f.date, f.feeYear),
      kind: 'income',
      amountCents: f.amountCents ?? 0,
      category: 'fees',
      source: 'fees',
      fee: { ...f, missingAmount: f.amountCents === null },
    });
  }
  return entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The configured start year, else the year of the oldest entry, else the current year. */
export function treasuryStartYear(start: TreasuryStart | null, entries: Entry[], currentYear: number): number {
  if (start) return start.year;
  return entries.length > 0 ? Math.min(yearOf(entries[0].date), currentYear) : currentYear;
}

/**
 * The years to choose from: the start year up to the current year, or a later year that has
 * entries or is already initialised as a fiscal year (`openYears`: the members' fee years).
 */
export function treasuryYears(startYear: number, entries: Entry[], currentYear: number, openYears: number[] = []): number[] {
  const last = Math.max(currentYear, startYear, ...entries.map((e) => yearOf(e.date)), ...openYears);
  return Array.from({ length: last - startYear + 1 }, (_, i) => startYear + i);
}

/**
 * One year's figures. Opening = the start's opening balance + every entry from the start year up
 * to the year before; entries dated before the start year are part of that opening balance.
 */
export function yearSummary(year: number, start: TreasuryStart | null, entries: Entry[]): YearSummary {
  const startYear = treasuryStartYear(start, entries, year);
  const tracked = entries.filter((e) => yearOf(e.date) >= startYear);
  const openingCents =
    (start?.openingCents ?? 0) + tracked.filter((e) => yearOf(e.date) < year).reduce((s, e) => s + signedCents(e), 0);
  const inYear = year < startYear ? [] : tracked.filter((e) => yearOf(e.date) === year);

  let incomeCents = 0;
  let expenseCents = 0;
  const cats = new Map<Category, CategoryTotal>();
  const months: MonthFlow[] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, incomeCents: 0, expenseCents: 0, balanceCents: 0 }));
  const missing = new Set<number>();
  for (const e of inYear) {
    const cat = cats.get(e.category) ?? { category: e.category, incomeCents: 0, expenseCents: 0 };
    const month = months[Number(e.date.slice(5, 7)) - 1];
    if (e.kind === 'income') {
      incomeCents += e.amountCents;
      cat.incomeCents += e.amountCents;
      month.incomeCents += e.amountCents;
    } else {
      expenseCents += e.amountCents;
      cat.expenseCents += e.amountCents;
      month.expenseCents += e.amountCents;
    }
    cats.set(e.category, cat);
    if (e.source === 'fees' && e.fee.missingAmount) missing.add(e.fee.feeYear);
  }
  let running = openingCents;
  for (const m of months) {
    running += m.incomeCents - m.expenseCents;
    m.balanceCents = running;
  }

  return {
    year,
    beforeStart: year < startYear,
    openingCents,
    incomeCents,
    expenseCents,
    closingCents: openingCents + incomeCents - expenseCents,
    byCategory: CATEGORIES.flatMap((c) => {
      const t = cats.get(c);
      return t ? [t] : [];
    }),
    months,
    entries: inYear,
    feeYearsWithoutAmount: [...missing].sort(),
  };
}
