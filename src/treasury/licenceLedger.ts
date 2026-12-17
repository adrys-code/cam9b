// Tresoreria → Llicències: what each soci owes for a year (the CAM 9B fee, plus the licence's
// federation part when they chose one), from member_licences and the catalogue in
// src/membership/licences.ts. "Paid" is the year's fee tick (membership_fees), the same as Quotes.
import { field } from '@/admin/memberExport';
import type { LicenceRow } from '@/membership/memberForm';
import type { MemberWithFee } from '@/membership/fees';
import { catalogueFor, choiceOf, priceOf, type Federation, type LicenceChoice } from '@/membership/licences';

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
  /** Socis with no choice for the year (left out of the amounts). */
  undecided: number;
  clubCents: number;
  federationCents: Record<Federation, number>;
  totalCents: number;
  paidCents: number;
};

export type Ledger = { year: number; hasPrices: boolean; rows: LedgerRow[]; totals: LedgerTotals };

export function licenceLedger(year: number, members: MemberWithFee[], licences: LicenceRow[]): Ledger {
  const catalogue = catalogueFor(year);
  const byUser = new Map(licences.map((l) => [l.userId, l]));
  const rows: LedgerRow[] = members
    .filter((m) => m.role !== 'user')
    .map((m) => {
      const l = byUser.get(m.id);
      const choice = l ? choiceOf(l.federation, l.code) : undefined;
      const price = catalogue && choice !== undefined ? priceOf(catalogue, choice) : null;
      return {
        id: m.id,
        name: m.full_name || m.email,
        choice,
        federationCents: price?.federationCents ?? 0,
        clubCents: price?.clubCents ?? 0,
        totalCents: price?.totalCents ?? 0,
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
      r.choice === undefined ? '' : euros(r.federationCents),
      r.choice === undefined ? '' : euros(r.clubCents),
      r.choice === undefined ? '' : euros(r.totalCents),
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
