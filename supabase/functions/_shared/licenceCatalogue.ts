/**
 * The club's yearly registration catalogue («Fitxa d'inscripció per a membres del CAM 9Barris»):
 * the shapes and the pure arithmetic. The prices themselves live in the database and admins set
 * them in Tresoreria for each year:
 *  - the club quota of year N is membership_fee_years.amount_cents (the year's fee amount);
 *  - the federation part of each licence is licence_prices (year, federation, code, cents).
 * Opening a year (set_fee_year) copies the previous year's licence prices. Amounts are integer
 * cents. Members store only the year, the federation and the code (member_licences), never a
 * price, so changing a price in Tresoreria changes what the form, the treasury and the online
 * payment show and charge.
 *
 * Shared by the app (src/membership/licences.ts re-exports it) and the Edge Functions: the online
 * fee payment (fee-checkout) builds the catalogue from the same tables on the server. Plain
 * TypeScript only (no imports), so it runs in Deno and in the app alike.
 */

export type Federation = 'feec' | 'fedme';
export type LicenceCode = 'A' | 'B' | 'C' | 'D' | 'E';

export const FEDERATIONS: readonly Federation[] = ['feec', 'fedme'];
export const LICENCE_CODES: readonly LicenceCode[] = ['A', 'B', 'C', 'D', 'E'];

/** The federation's part of each licence ("Llicències Majors"), without the club fee. */
export type LicencePrices = Record<Federation, Record<LicenceCode, number>>;

/** One licence_prices row. */
export type LicencePriceRow = { year: number; federation: string; code: string; cents: number };

export type Catalogue = {
  year: number;
  /** The CAM 9B fee, paid by everyone (with or without a licence): the year's Tresoreria amount. */
  clubFeeCents: number;
  licences: LicencePrices;
};

/** Where and how to pay by transfer: not prices, so they stay here. */
export const CLUB_PAYMENT: {
  /** The club's bank account. Not provided by the club yet: null hides the line. Never put a made-up number here. */
  bankAccount: string | null;
  /** Where the payment receipt goes, and who to ask about other licences. */
  contactEmail: string;
  contactPhone: string;
} = {
  bankAccount: null,
  contactEmail: 'camnoubarris@gmail.com',
  contactPhone: '676015635',
};

/** `year`'s licence prices from licence_prices rows, or null unless every federation and code has one. */
export function pricesFromRows(rows: readonly LicencePriceRow[] | null | undefined, year: number): LicencePrices | null {
  const prices = { feec: {}, fedme: {} } as Record<Federation, Partial<Record<LicenceCode, number>>>;
  for (const r of rows ?? []) {
    if (r.year !== year || !isFederation(r.federation) || !isLicenceCode(r.code)) continue;
    if (!Number.isInteger(r.cents) || r.cents < 0) continue;
    prices[r.federation][r.code] = r.cents;
  }
  const complete = FEDERATIONS.every((f) => LICENCE_CODES.every((c) => prices[f][c] !== undefined));
  return complete ? (prices as LicencePrices) : null;
}

/**
 * `year`'s catalogue: its club quota (membership_fee_years.amount_cents; null/undefined = year not
 * opened in Tresoreria) and its licence prices. null when either is missing: nothing to show or
 * charge for that year.
 */
export function catalogueFromRows(
  year: number,
  clubFeeCents: number | null | undefined,
  rows: readonly LicencePriceRow[] | null | undefined,
): Catalogue | null {
  if (typeof clubFeeCents !== 'number' || !Number.isInteger(clubFeeCents) || clubFeeCents < 0) return null;
  const licences = pricesFromRows(rows, year);
  return licences ? { year, clubFeeCents, licences } : null;
}

/**
 * The year of the members' form (Fitxa de soci, member_licences): the year open in Tresoreria
 * (the newest one, the same the fee is paid for); while none is open, the newest year with
 * licence prices, else `fallbackYear` (the current year).
 */
export function formYearFor(openYear: number | null, pricedYears: readonly number[], fallbackYear: number): number {
  if (openYear !== null) return openYear;
  return pricedYears.length > 0 ? Math.max(...pricedYears) : fallbackYear;
}

/** A member's choice for one year: no licence (club fee only) or a federation and a code. */
export type LicenceChoice = { federation: Federation; code: LicenceCode } | null;

export type Breakdown = { federationCents: number; clubCents: number; totalCents: number };

/** What a choice costs in that year's catalogue: the federation part, the club fee and the total. */
export function priceOf(catalogue: Catalogue, choice: LicenceChoice): Breakdown {
  const federationCents = choice ? catalogue.licences[choice.federation][choice.code] : 0;
  return { federationCents, clubCents: catalogue.clubFeeCents, totalCents: federationCents + catalogue.clubFeeCents };
}

export function isFederation(v: unknown): v is Federation {
  return v === 'feec' || v === 'fedme';
}

export function isLicenceCode(v: unknown): v is LicenceCode {
  return typeof v === 'string' && (LICENCE_CODES as readonly string[]).includes(v);
}

/** A stored row (nullable columns) as a choice; anything inconsistent reads as no licence. */
export function choiceOf(federation: string | null | undefined, code: string | null | undefined): LicenceChoice {
  return isFederation(federation) && isLicenceCode(code) ? { federation, code } : null;
}
