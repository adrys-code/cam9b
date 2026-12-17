// The shop's catalogue rules (Botiga), shared by the app and the Edge Function shop-checkout:
// which variants a product has, which photos show for a colour, and the server-side pricing of a
// cart. Pure (no Deno/Node APIs): jest tests it as is.
//
// A product's variants are optional: models (e.g. Home / Dona, each listing the colours it comes
// in), colours (name + swatch) and sizes. A cart line names its variant with '' for "none".

export type ShopColor = { key: string; name: string; hex: string; /** Second tone of a bicolour swatch (the polar's black panels). */ panel?: string };
export type ShopModel = { name: string; /** Colour keys this model comes in; absent or empty = every colour. */ colors?: string[] };
export type ShopOptions = { models?: ShopModel[]; colors?: ShopColor[]; sizes?: string[] };
export type ShopPhoto = { path: string; color: string | null };
export type ShopSpec = [string, string];

export type ShopProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  active: boolean;
  sort: number;
  options: ShopOptions;
  photos: ShopPhoto[];
  specs: ShopSpec[];
  /** Its Botiga category (shop_categories.id); absent or null = none (shown under «Tot» only). */
  categoryId?: string | null;
};

/** A product + variant + quantity, as the cart stores it ('' = no model / colour / size). */
export type CartItem = { productId: string; model: string; color: string; size: string; quantity: number };

export const MAX_QUANTITY = 20;

const arr = <T>(v: unknown, ok: (x: unknown) => x is T): T[] => (Array.isArray(v) ? v.filter(ok) : []);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';

/** The options column, tolerant of anything malformed (dropped, never thrown). */
export function parseOptions(raw: unknown): ShopOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const colors = arr(o.colors, (c): c is ShopColor => !!c && typeof c === 'object' && isStr((c as ShopColor).key) && isStr((c as ShopColor).name)).map(
    (c) => ({ key: c.key, name: c.name, hex: typeof c.hex === 'string' ? c.hex : '', ...(isStr(c.panel) ? { panel: c.panel } : null) }),
  );
  const models = arr(o.models, (m): m is ShopModel => !!m && typeof m === 'object' && isStr((m as ShopModel).name)).map((m) => ({
    name: m.name,
    colors: arr(m.colors, isStr),
  }));
  const sizes = arr(o.sizes, isStr);
  const out: ShopOptions = {};
  if (models.length > 0) out.models = models;
  if (colors.length > 0) out.colors = colors;
  if (sizes.length > 0) out.sizes = sizes;
  return out;
}

export function parsePhotos(raw: unknown): ShopPhoto[] {
  return arr(raw, (p): p is ShopPhoto => !!p && typeof p === 'object' && isStr((p as ShopPhoto).path)).map((p) => ({
    path: p.path,
    color: isStr(p.color) ? p.color : null,
  }));
}

export function parseSpecs(raw: unknown): ShopSpec[] {
  return arr(raw, (s): s is ShopSpec => Array.isArray(s) && s.length === 2 && isStr(s[0]) && typeof s[1] === 'string').map(
    ([k, v]) => [k, v] as ShopSpec,
  );
}

/** A database row (shop_products) as a ShopProduct. */
export function productFromRow(r: {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_cents: number;
  active: boolean;
  sort: number;
  options: unknown;
  photos: unknown;
  specs: unknown;
  category_id?: string | null;
}): ShopProduct {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description ?? '',
    priceCents: r.price_cents,
    active: r.active,
    sort: r.sort,
    options: parseOptions(r.options),
    photos: parsePhotos(r.photos),
    specs: parseSpecs(r.specs),
    categoryId: r.category_id ?? null,
  };
}

/** The model names ([] when the product has no models). */
export const modelsOf = (p: ShopProduct): string[] => (p.options.models ?? []).map((m) => m.name);

/** The colours a model comes in (every colour when the product has no models or the model lists none). */
export function colorsFor(p: ShopProduct, model: string): ShopColor[] {
  const all = p.options.colors ?? [];
  const m = (p.options.models ?? []).find((x) => x.name === model);
  if (!m || !m.colors || m.colors.length === 0) return all;
  return m.colors.flatMap((k) => all.filter((c) => c.key === k));
}

/** Every colour of the product, once (for the catalogue's dots). */
export function allColors(p: ShopProduct): ShopColor[] {
  const models = p.options.models ?? [];
  if (models.length === 0) return p.options.colors ?? [];
  const keys = new Set(models.flatMap((m) => colorsFor(p, m.name).map((c) => c.key)));
  return (p.options.colors ?? []).filter((c) => keys.has(c.key));
}

export const sizesOf = (p: ShopProduct): string[] => p.options.sizes ?? [];

export const colorName = (p: ShopProduct, key: string): string => (p.options.colors ?? []).find((c) => c.key === key)?.name ?? '';

/**
 * The photos for a colour: its own, else (`sample` = the colour shown instead) the first colour
 * that has photos, else the photos with no colour, else all of them.
 */
export function photosFor(p: ShopProduct, color: string): { photos: ShopPhoto[]; sample: string | null } {
  const own = p.photos.filter((ph) => color !== '' && ph.color === color);
  if (own.length > 0) return { photos: own, sample: null };
  const neutral = p.photos.filter((ph) => ph.color === null);
  if (color === '' || !(p.options.colors ?? []).length) return { photos: neutral.length > 0 ? neutral : p.photos, sample: null };
  const withColor = p.photos.find((ph) => ph.color !== null);
  if (withColor?.color) return { photos: p.photos.filter((ph) => ph.color === withColor.color), sample: withColor.color };
  return { photos: neutral.length > 0 ? neutral : p.photos, sample: null };
}

/** The first photo to show for a cart / order line. */
export const linePhoto = (p: ShopProduct, color: string): string | null => photosFor(p, color).photos[0]?.path ?? null;

/** The choice a product page starts with: first model, its first colour that has photos (else the first), no size. */
export function defaultChoice(p: ShopProduct): { model: string; color: string; size: string } {
  const model = modelsOf(p)[0] ?? '';
  const colors = colorsFor(p, model);
  const withPhoto = colors.find((c) => p.photos.some((ph) => ph.color === c.key));
  return { model, color: (withPhoto ?? colors[0])?.key ?? '', size: '' };
}

export type VariantProblem = 'model' | 'color' | 'size' | 'quantity';

/** Why a cart item is not a valid variant of the product (null = it is). */
export function variantProblem(p: ShopProduct, item: Pick<CartItem, 'model' | 'color' | 'size' | 'quantity'>): VariantProblem | null {
  const models = modelsOf(p);
  if (models.length > 0 ? !models.includes(item.model) : item.model !== '') return 'model';
  const colors = colorsFor(p, item.model);
  if (colors.length > 0 ? !colors.some((c) => c.key === item.color) : item.color !== '') return 'color';
  const sizes = sizesOf(p);
  if (sizes.length > 0 ? !sizes.includes(item.size) : item.size !== '') return 'size';
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) return 'quantity';
  return null;
}

/** "Home · Gris marí · M" ('' with no variant). */
export function variantLabel(v: { model: string; colorName: string; size: string }): string {
  return [v.model, v.colorName, v.size].filter((s) => s !== '').join(' · ');
}

/** The order's reference as people say it: B-0007. */
export const orderRef = (n: number): string => `B-${String(n).padStart(4, '0')}`;

export type PricedLine = {
  product_id: string;
  product_name: string;
  model: string;
  color: string;
  color_name: string;
  size: string;
  photo: string | null;
  quantity: number;
  unit_price_cents: number;
};

export type CartPrice =
  | { ok: true; lines: PricedLine[]; totalCents: number }
  | { ok: false; error: 'empty' | 'unavailable' | 'invalid' };

/**
 * The cart priced from the catalogue (the server's prices, never the app's). 'unavailable' when a
 * product is gone or inactive, 'invalid' when a variant no longer exists (an admin changed it).
 */
export function priceCart(products: ShopProduct[], items: CartItem[]): CartPrice {
  if (items.length === 0) return { ok: false, error: 'empty' };
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines: PricedLine[] = [];
  for (const it of items) {
    const p = byId.get(it.productId);
    if (!p || !p.active) return { ok: false, error: 'unavailable' };
    if (variantProblem(p, it)) return { ok: false, error: 'invalid' };
    lines.push({
      product_id: p.id,
      product_name: p.name,
      model: it.model,
      color: it.color,
      color_name: colorName(p, it.color),
      size: it.size,
      photo: linePhoto(p, it.color),
      quantity: it.quantity,
      unit_price_cents: p.priceCents,
    });
  }
  return { ok: true, lines, totalCents: lines.reduce((s, l) => s + l.quantity * l.unit_price_cents, 0) };
}

/** 35,00 € (Catalan/Spanish format, also for emails). */
export function euros(cents: number): string {
  const sign = cents < 0 ? '−' : '';
  const abs = Math.abs(Math.round(cents));
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${whole},${String(abs % 100).padStart(2, '0')} €`;
}
