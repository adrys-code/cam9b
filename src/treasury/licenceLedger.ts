// Tresoreria → Llicències: what each soci owes for a year (the CAM 9B fee, plus the licence's
// federation part when they chose one), from member_licences and the year's prices set in
// Tresoreria (getCatalogue). "Paid" is the year's fee tick (membership_fees), the same as Quotes.
import { field } from '@/admin/memberExport';
import type { LicenceRow } from '@/membership/memberForm';
import type { MemberWithFee } from '@/membership/fees';
import { choiceOf, priceOf, type Catalogue, type Federation, type LicenceChoice, type LicenceCode } from '@/membership/licences';

import type { FeePayment } from './ledger';

export type LedgerRow = {
  id: string;
  name: string;
  /** undefined = no choice for the year yet; null = club fee only. */
  choice: LicenceChoice | undefined;
  federationCents: number;
  clubCents: number;
  totalCents: number;
  paid: boolean;
};

export type LedgerTotals = {
  members: number;
  /** Socis with no licence choice for the year (counted with the club fee only). */
  undecided: number;
  clubCents: number;
  federationCents: Record<Federation, number>;
  totalCents: number;
  paidCents: number;
};

export type Ledger = { year: number; hasPrices: boolean; rows: LedgerRow[]; totals: LedgerTotals };

/**
 * `catalogue`: the year's prices (getCatalogue); null = no licence prices. `clubFeeCents`: the
 * year's club fee from Quotes, which every soci owes whatever their licence choice (also when the
 * year has no licence prices or they have not chosen yet); the catalogue's own wins when present.
 */
export function licenceLedger(
  year: number,
  members: MemberWithFee[],
  licences: LicenceRow[],
  catalogue: Catalogue | null,
  clubFeeCents: number | null = null,
): Ledger {
  if (catalogue?.year !== year) catalogue = null;
  const club = catalogue?.clubFeeCents ?? clubFeeCents ?? 0;
  const byUser = new Map(licences.map((l) => [l.userId, l]));
  const rows: LedgerRow[] = members
    .filter((m) => m.role !== 'user')
    .map((m) => {
      const l = byUser.get(m.id);
      const choice = l ? choiceOf(l.federation, l.code) : undefined;
      // The federation part only for a chosen licence with prices; the club fee always.
      const federationCents = catalogue && choice ? priceOf(catalogue, choice).federationCents : 0;
      return {
        id: m.id,
        name: m.full_name || m.email,
        choice,
        federationCents,
        clubCents: club,
        totalCents: federationCents + club,
        paid: !!m.fee_paid_on,
      };
    });
  const totals: LedgerTotals = {
    members: rows.length,
    undecided: rows.filter((r) => r.choice === undefined).length,
    clubCents: 0,
    federationCents: { feec: 0, fedme: 0 },
    totalCents: 0,
    paidCents: 0,
  };
  for (const r of rows) {
    totals.clubCents += r.clubCents;
    if (r.choice) totals.federationCents[r.choice.federation] += r.federationCents;
    totals.totalCents += r.totalCents;
    if (r.paid) totals.paidCents += r.totalCents;
  }
  return { year, hasPrices: catalogue !== null, rows, totals };
}

/** "FEEC B", "Només quota" / "Sense triar" (labels passed in, already translated). */
export function choiceLabel(choice: LicenceChoice | undefined, labels: { clubOnly: string; undecided: string }): string {
  if (choice === undefined) return labels.undecided;
  return choice ? `${choice.federation.toUpperCase()} ${choice.code}` : labels.clubOnly;
}

const euros = (cents: number) => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;

/** The ledger as a CSV for Excel (BOM, semicolons, amounts "110,90"), with the totals last. */
export function ledgerCsv(
  ledger: Ledger,
  text: { header: string[]; clubOnly: string; undecided: string; yes: string; no: string; total: string },
): string {
  const lines = ledger.rows.map((r) =>
    [
      r.name,
      choiceLabel(r.choice, text),
      euros(r.federationCents),
      euros(r.clubCents),
      euros(r.totalCents),
      r.paid ? text.yes : text.no,
    ]
      .map((v) => field(v))
      .join(';'),
  );
  const t = ledger.totals;
  const totalLine = [text.total, '', euros(t.federationCents.feec + t.federationCents.fedme), euros(t.clubCents), euros(t.totalCents), euros(t.paidCents)]
    .map((v) => field(v))
    .join(';');
  return `﻿${[text.header.join(';'), ...lines, totalLine].join('\r\n')}\r\n`;
}

export type CollectionLine = { federation: Federation; code: LicenceCode; count: number; cents: number };

/** Licence parts collected online for a fee year: pass-through money the club owes the federations. */
export type LicenceCollections = {
  year: number;
  /** Per federation (FEEC first) and code. */
  lines: CollectionLine[];
  /** What the club has to pay on to each federation. */
  owed: Record<Federation, number>;
  totalCents: number;
  /** Members whose licence was paid online. */
  memberIds: Set<string>;
};

const FED_ORDER: Record<Federation, number> = { feec: 0, fedme: 1 };

export function licenceCollections(year: number, fees: FeePayment[]): LicenceCollections {
  const byKey = new Map<string, CollectionLine>();
  const owed: Record<Federation, number> = { feec: 0, fedme: 0 };
  const memberIds = new Set<string>();
  for (const f of fees) {
    if (f.feeYear !== year || !f.viaStripe || !f.licence || f.licence.cents <= 0) continue;
    const { federation, code, cents } = f.licence;
    const key = `${federation}:${code}`;
    const line = byKey.get(key) ?? { federation, code, count: 0, cents: 0 };
    line.count += 1;
    line.cents += cents;
    byKey.set(key, line);
    owed[federation] += cents;
    memberIds.add(f.member.id);
  }
  const lines = [...byKey.values()].sort((a, b) => FED_ORDER[a.federation] - FED_ORDER[b.federation] || a.code.localeCompare(b.code));
  return { year, lines, owed, totalCents: owed.feec + owed.fedme, memberIds };
}
