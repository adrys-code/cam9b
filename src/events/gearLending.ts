import { useCallback } from 'react';

import { useLoader } from '@/lib/useLoader';
import { getAvailability, listItems } from '@/material/api';

import { utcToMadridParts } from './dates';
import { catalogKeyOf, gearToken, parseGear } from './gearCatalog';

/** What the club lends for a catalog entry: free units for the outing days and where to reserve. */
export type Lending = { available: number; href: string };
type Days = { from: string; to: string };

/** The outing's Madrid days (YYYY-MM-DD): start day to end day, or just the start day. */
export function outingDays(startsAt: string, endsAt: string | null): Days {
  const from = utcToMadridParts(startsAt).date;
  return { from, to: endsAt ? utcToMadridParts(endsAt).date : from };
}

/** Inventory items linked to a catalog key (gear_items.catalog_key) → lending info per key. */
export function lendingByKey(items: { id: string; catalog_key: string | null }[], available: Record<string, number>, days: Days): Record<string, Lending> {
  const out: Record<string, Lending> = {};
  for (const item of items) {
    const key = item.catalog_key && catalogKeyOf(gearToken(item.catalog_key));
    if (!key) continue;
    out[key] = { available: available[item.id] ?? 0, href: `/material?item=${item.id}&from=${days.from}&to=${days.to}` };
  }
  return out;
}

/**
 * Lending info for an outing's gear list, for members only (`enabled`): anyone else never asks
 * the inventory (RLS would return nothing anyway). Errors leave the plain checklist.
 */
export function useGearLending(event: { gear: string; starts_at: string; ends_at: string | null } | null, enabled: boolean): Record<string, Lending> {
  const gear = event?.gear ?? '';
  const startsAt = event?.starts_at ?? '';
  const endsAt = event?.ends_at ?? null;
  const wanted = enabled && !!startsAt && parseGear(gear).some((g) => catalogKeyOf(g) !== null);
  const fetcher = useCallback(async () => {
    if (!wanted) return {};
    try {
      const days = outingDays(startsAt, endsAt);
      const [items, available] = await Promise.all([listItems(), getAvailability(days.from, days.to)]);
      return lendingByKey(items, available, days);
    } catch {
      return {};
    }
  }, [wanted, startsAt, endsAt]);
  const { data } = useLoader<Record<string, Lending>>(fetcher);
  return data ?? {};
}
