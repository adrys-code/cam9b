/**
 * The club's yearly registration catalogue, from «Fitxa d'inscripció per a membres del CAM 9Barris».
 * Update it here once a year: add the new year to CATALOGUES. The year members fill in and pay is
 * the one opened in Tresoreria (membership_fee_years); a year without its own entry here borrows
 * the newest earlier prices (catalogueFor) until they are added. Amounts are integer cents. Members store only the year, the federation and the code
 * (member_licences), never a price, so changing a price here changes what the treasury shows.
 *
 * Shared by the app (src/membership/licences.ts re-exports it) and the Edge Functions: the online
 * fee payment (fee-checkout) charges exactly these amounts, computed on the server. Plain
 * TypeScript only (no imports), so it runs in Deno and in the app alike.
 */

export type Federation = 'feec' | 'fedme';
export type LicenceCode = 'A' | 'B' | 'C' | 'D' | 'E';

export const FEDERATIONS: readonly Federation[] = ['feec', 'fedme'];
export const LICENCE_CODES: readonly LicenceCode[] = ['A', 'B', 'C', 'D', 'E'];

export type Catalogue = {
  year: number;
  /**
   * Set when `year` has no catalogue of its own and borrows the prices of this earlier one
   * (catalogueFor). The owner should add the new year's FEEC/FEDME prices (docs/STRIPE.md).
   */
  pricesYear?: number;
  /** The CAM 9B fee, paid by everyone (with or without a licence). */
  clubFeeCents: number;
  /** The federation's part of each licence ("Llicències Majors"), without the club fee. */
  licences: Record<Federation, Record<LicenceCode, number>>;
  /**
   * The club's bank account for the transfer. Not provided by the club yet: null hides the line.
   * Never put a made-up number here.
   */
  bankAccount: string | null;
  /** Where the payment receipt goes, and who to ask about other licences. */
  contactEmail: string;
  contactPhone: string;
};

export const CATALOGUES: Record<number, Catalogue> = {
  2027: {
    year: 2027,
    clubFeeCents: 3000,
    licences: {
      // "Llicències Majors No habilitada" (FEEC)
      feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
      // "Llicències Majors Habilitada" (FEDME)
      fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
    },
    bankAccount: null,
    contactEmail: 'camnoubarris@gmail.com',
    contactPhone: '676015635',
  },
};

/**
 * The newest catalogue: the form's year only while Tresoreria has no year open (or the open one
 * predates every catalogue). The payable year itself is the one opened in Tresoreria.
 */
export const CURRENT_CATALOGUE: Catalogue = CATALOGUES[Math.max(...Object.keys(CATALOGUES).map(Number))];
export const LICENCE_YEAR = CURRENT_CATALOGUE.year;

/**
 * The prices for `year`: its own catalogue, or, when it has none yet (Tresoreria opened a year
 * before its prices were added here), the newest earlier one, relabelled as `year` with
 * `pricesYear` saying where the prices come from. null before the first catalogue (e.g. 2026).
 */
export function catalogueFor(year: number): Catalogue | null {
  if (CATALOGUES[year]) return CATALOGUES[year];
  const earlier = Object.keys(CATALOGUES)
    .map(Number)
    .filter((y) => y < year);
  if (earlier.length === 0) return null;
  const base = CATALOGUES[Math.max(...earlier)];
  return { ...base, year, pricesYear: base.year };
}

/**
 * The year of the members' form (Fitxa de soci, member_licences): the year open in Tresoreria
 * when there are prices for it, else the newest catalogue's year (nothing open yet, or only a
 * year before the first catalogue).
 */
export function formYearFor(openYear: number | null): number {
  return openYear !== null && catalogueFor(openYear) ? openYear : LICENCE_YEAR;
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
