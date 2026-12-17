import type { ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';

/**
 * Botiga categories (shop_categories): the catalogue's chips and the admin's category list. Pure.
 * A category's slug is the catalogue's `?cat=`; `nameEs` falls back to the Catalan `name`.
 */
export type ShopCategory = { id: string; slug: string; name: string; nameEs: string | null; sort: number };

export const categoryName = (c: ShopCategory, lang: string): string => (lang.startsWith('es') && c.nameEs?.trim() ? c.nameEs.trim() : c.name);

export const sortCategories = (cats: ShopCategory[]): ShopCategory[] =>
  [...cats].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'ca'));

export type CatalogueView = {
  /** The category chosen, or null for «Tot» (also for an unknown slug or one with nothing on sale). */
  selected: ShopCategory | null;
  /** The products on sale in the chosen category (all of them under «Tot»). */
  products: ShopProduct[];
  /** How many products are on sale in total (the «Tot» chip). */
  total: number;
  /** One chip per category with products on sale, in order, with its count. */
  chips: { category: ShopCategory; count: number }[];
  categoryOf: (p: ShopProduct) => ShopCategory | null;
};

/** What the catalogue shows for `?cat=<slug>`: only products on sale count, hidden ones never show. */
export function catalogueView(products: ShopProduct[], categories: ShopCategory[], slug: string | undefined): CatalogueView {
  const onSale = products.filter((p) => p.active);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const counts = new Map<string, number>();
  for (const p of onSale) if (p.categoryId && byId.has(p.categoryId)) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
  const chips = sortCategories(categories)
    .filter((c) => (counts.get(c.id) ?? 0) > 0)
    .map((category) => ({ category, count: counts.get(category.id) ?? 0 }));
  const selected = chips.find((c) => c.category.slug === slug)?.category ?? null;
  return {
    selected,
    products: selected ? onSale.filter((p) => p.categoryId === selected.id) : onSale,
    total: onSale.length,
    chips,
    categoryOf: (p) => (p.categoryId ? (byId.get(p.categoryId) ?? null) : null),
  };
}

/**
 * Moving a category one place up (-1) or down (+1): the sorts to save. Swaps with the neighbour;
 * when sorts repeat, renumbers the list (10, 20, …) in its new order. [] at either end.
 */
export function moveCategory(categories: ShopCategory[], id: string, step: -1 | 1): { id: string; sort: number }[] {
  const list = sortCategories(categories);
  const i = list.findIndex((c) => c.id === id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= list.length) return [];
  if (new Set(list.map((c) => c.sort)).size === list.length) {
    return [
      { id: list[i].id, sort: list[j].sort },
      { id: list[j].id, sort: list[i].sort },
    ];
  }
  const moved = [...list];
  [moved[i], moved[j]] = [moved[j], moved[i]];
  const sortOf = new Map(moved.map((c, k) => [c.id, (k + 1) * 10]));
  return list.filter((c) => c.sort !== sortOf.get(c.id)).map((c) => ({ id: c.id, sort: sortOf.get(c.id)! }));
}
