// «La teva reserva» on /material: what a member has picked (units per item id) and the catalogue
// filters around it. Pure functions, so the page stays a thin layer over them.
import type { BookingLine } from './api';
import { matches } from './search';
import type { GearCategory, GearItem } from './types';

/** Units picked per item id; an item with no units is not in it. */
export type Selection = Record<string, number>;

/** One more unit of `id`, unless all `free` units are already picked (then the same object). */
export function addOne(sel: Selection, id: string, free: number): Selection {
  const q = sel[id] ?? 0;
  return q < free ? { ...sel, [id]: q + 1 } : sel;
}

/** The stepper: `delta` units more or less, never above `free`; at zero the line goes. */
export function step(sel: Selection, id: string, delta: number, free: number): Selection {
  const q = (sel[id] ?? 0) + delta;
  if (q > free) return sel;
  const { [id]: _gone, ...rest } = sel;
  return q <= 0 ? rest : { ...rest, [id]: q };
}

/**
 * The selection kept within `free` (free units per item for the chosen dates): new dates may have
 * fewer units, or none. Unknown availability (`null`) leaves it as it is.
 */
export function reconcile(sel: Selection, free: Record<string, number> | null): Selection {
  if (!free) return sel;
  let changed = false;
  const next: Selection = {};
  for (const [id, q] of Object.entries(sel)) {
    const kept = Math.min(q, free[id] ?? 0);
    if (kept !== q) changed = true;
    if (kept > 0) next[id] = kept;
  }
  return changed ? next : sel;
}

export function totalPieces(sel: Selection): number {
  return Object.values(sel).reduce((sum, q) => sum + q, 0);
}

/** The picked items as booking lines, in the order of `items` (the catalogue's). */
export function bookingLines(sel: Selection, items: GearItem[]): BookingLine[] {
  return items.filter((i) => (sel[i.id] ?? 0) > 0).map((i) => ({ itemId: i.id, qty: sel[i.id] }));
}

export type CategoryFilter = 'all' | GearCategory;

/** How many items each category has, plus `all`. */
export function categoryCounts(items: GearItem[]): Partial<Record<CategoryFilter, number>> {
  const counts: Partial<Record<CategoryFilter, number>> = { all: items.length };
  for (const i of items) counts[i.category] = (counts[i.category] ?? 0) + 1;
  return counts;
}

/** The items of `category` whose name or notes contain `query` (case- and accent-insensitive). */
export function filterItems(items: GearItem[], category: CategoryFilter, query: string): GearItem[] {
  return items.filter(
    (i) => (category === 'all' || i.category === category) && (matches(i.name, query) || (!!query.trim() && matches(i.notes ?? '', query))),
  );
}
