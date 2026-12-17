import { space } from '@/theme/tokens';

/** Gap between small cards (`MemberCard`, `AdminItemCard`) in a grid. */
export const CARD_GAP = space.md;
/** Screen side padding (space.lg each side). */
const SIDE = 2 * space.lg;

/**
 * Columns of small cards inside a `Screen` column of `maxWidth`: as many cards of at least `min`
 * px as fit, never fewer than two (phones, and before hydration when the width is 0).
 */
export function gridColumns(viewportWidth: number, maxWidth: number, min: number): number {
  const content = Math.min(viewportWidth - SIDE, maxWidth);
  return Math.max(2, Math.floor((content + CARD_GAP) / (min + CARD_GAP)));
}

/** Splits a list into rows of `n` (the last one may be shorter). */
export function rowsOf<T>(list: T[], n: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += n) rows.push(list.slice(i, i + n));
  return rows;
}
