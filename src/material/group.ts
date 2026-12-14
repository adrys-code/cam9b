import { ALL_CATEGORIES, type GearCategory, type GearItem } from './types';

export type CategoryGroup = { category: GearCategory; items: GearItem[] };

/** Items grouped by category in the club's display order (legacy ones last); empty categories are left out. */
export function groupByCategory(items: GearItem[]): CategoryGroup[] {
  return ALL_CATEGORIES.map((category) => ({ category, items: items.filter((i) => i.category === category) })).filter(
    (g) => g.items.length > 0,
  );
}
