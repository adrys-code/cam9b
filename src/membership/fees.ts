import { utcToMadridParts } from '@/events/dates';
import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import { raise } from './api';
import { catalogueFromRows, pricesFromRows, type Catalogue, type LicencePrices } from './licences';

type ListRow = Database['public']['Functions']['admin_member_list']['Returns'][number];

/** A member as the admin sees them, with the fee for the chosen year (null fields = not paid). */
export type MemberWithFee = Omit<ListRow, 'phone' | 'avatar_path' | 'licence_expires_on' | 'fee_paid_on' | 'fee_note' | 'fee_via_stripe'> & {
  phone: string | null;
  avatar_path: string | null;
  licence_expires_on: string | null;
  fee_paid_on: string | null;
  fee_note: string | null;
  /** The year's fee was paid online (Stripe), not ticked by an admin. */
  fee_via_stripe?: boolean;
};

export type FeeYear = { year: number; amountCents: number };
export type MyFee = { year: number; paidOn: string | null; amountCents: number | null };

export async function listMembersWithFees(year: number): Promise<MemberWithFee[]> {
  const { data, error } = await supabase.rpc('admin_member_list', { p_year: year });
  raise(error);
  return (data ?? []) as MemberWithFee[];
}

export async function setFee(
  userId: string,
  year: number,
  paid: boolean,
  opts: { paidOn?: string; note?: string } = {},
): Promise<void> {
  const { error } = await supabase.rpc('set_fee', {
    p_user: userId,
    p_year: year,
    p_paid: paid,
    p_paid_on: opts.paidOn,
    p_note: opts.note ?? '',
  });
  raise(error);
}

export async function listFeeYears(): Promise<FeeYear[]> {
  const { data, error } = await supabase.from('membership_fee_years').select('year, amount_cents').order('year');
  raise(error);
  return (data ?? []).map((r) => ({ year: r.year, amountCents: r.amount_cents }));
}

export async function setFeeYear(year: number, amountCents: number): Promise<void> {
  const { error } = await supabase.rpc('set_fee_year', { p_year: year, p_amount_cents: amountCents });
  raise(error);
}

/**
 * The year members see and pay: the newest one admins have opened in Tresoreria (a fee amount in
 * membership_fee_years). null while none is open. fee-checkout reads the same thing on the server.
 */
export async function getOpenFeeYear(): Promise<number | null> {
  const { data, error } = await supabase.from('membership_fee_years').select('year').order('year', { ascending: false }).limit(1);
  raise(error);
  return data?.[0]?.year ?? null;
}

/** The signed-in member's fee for a year. Filters by user: RLS lets admins read everyone's rows. */
export async function getMyFee(userId: string, year: number): Promise<MyFee> {
  const [fee, amount] = await Promise.all([
    supabase.from('membership_fees').select('paid_on').eq('user_id', userId).eq('year', year).maybeSingle(),
    supabase.from('membership_fee_years').select('amount_cents').eq('year', year).maybeSingle(),
  ]);
  raise(fee.error);
  raise(amount.error);
  return { year, paidOn: fee.data?.paid_on ?? null, amountCents: amount.data?.amount_cents ?? null };
}

/**
 * A year's catalogue: its club quota (the Tresoreria amount) and licence prices (licence_prices),
 * as the form shows them and the online payment charges them. null while either is missing.
 */
export async function getCatalogue(year: number): Promise<Catalogue | null> {
  const [fee, prices] = await Promise.all([
    supabase.from('membership_fee_years').select('amount_cents').eq('year', year).maybeSingle(),
    supabase.from('licence_prices').select('year, federation, code, cents').eq('year', year),
  ]);
  raise(fee.error);
  raise(prices.error);
  return catalogueFromRows(year, fee.data?.amount_cents, prices.data);
}

/** A year's licence prices (federation part, cents), or null when not all set. */
export async function getLicencePrices(year: number): Promise<LicencePrices | null> {
  const { data, error } = await supabase.from('licence_prices').select('year, federation, code, cents').eq('year', year);
  raise(error);
  return pricesFromRows(data, year);
}

/** Sets every licence price of a year opened in Tresoreria (admins only). */
export async function setLicencePrices(year: number, prices: LicencePrices): Promise<void> {
  const { error } = await supabase.rpc('set_licence_prices', { p_year: year, p_prices: prices });
  raise(error);
}

/** The newest year with licence prices, or null when there are none. */
export async function getNewestPricedYear(): Promise<number | null> {
  const { data, error } = await supabase.from('licence_prices').select('year').order('year', { ascending: false }).limit(1);
  raise(error);
  return data?.[0]?.year ?? null;
}

/** The handling fee of Botiga orders paid online («Despeses de gestió», cents; 0 = none). Admins only. */
export async function getHandlingFee(): Promise<number> {
  const { data, error } = await supabase.from('payment_settings').select('handling_fee_cents').maybeSingle();
  raise(error);
  return data?.handling_fee_cents ?? 0;
}

export async function setHandlingFee(cents: number): Promise<void> {
  const { error } = await supabase.rpc('set_handling_fee', { p_cents: cents });
  raise(error);
}

/** "40", "35,50" or "12.5" → cents; null when empty or not a non-negative amount. */
export function eurosToCents(input: string): number | null {
  const s = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** 4000 → "40 €", 3550 → "35,50 €". */
export function formatEuros(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest === 0 ? `${euros} €` : `${euros},${String(rest).padStart(2, '0')} €`;
}

/** Madrid calendar date (YYYY-MM-DD) at the given instant. */
export function madridDate(ms: number): string {
  return utcToMadridParts(new Date(ms).toISOString()).date;
}
