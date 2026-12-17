import type { TFunction } from 'i18next';

import { orderRef } from '../../supabase/functions/_shared/shopCatalogue';
import type { Entry } from './ledger';

/** 'YYYY-MM-DD' → '14/06/2026' (built from the text: no time zone can shift it). */
export function formatDay(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** Month name in the UI language, capitalised ("Gener", "Junio"). */
export function monthName(month: number, lang: string): string {
  const name = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'ca-ES', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * What an entry is: the movement's concept, "Quota soci 2026 · Anna Sòcia" for a member's fee, or
 * "Botiga · comanda B-0007 · Anna Sòcia" for a shop order.
 */
export function entryConcept(e: Entry, t: TFunction): string {
  if (e.source === 'manual') return e.movement.concept;
  if (e.source === 'shop') return t('treasury.shop.concept', { ref: orderRef(e.sale.orderNumber), name: e.sale.buyerName });
  return t('treasury.fees.memberConcept', { year: e.fee.feeYear, name: e.fee.member.name });
}
