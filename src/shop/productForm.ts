import { centsToInput, parseEuros } from '@/treasury/money';

import type { ShopColor, ShopModel, ShopOptions, ShopPhoto, ShopSpec } from '../../supabase/functions/_shared/shopCatalogue';
import type { ProductInput, ShopProduct } from './api';

/**
 * Admin › Botiga › Productes: a product as the edit form holds it (text fields) and back. Pure.
 * Models and sizes are comma lists; each colour lists the models it comes in (empty = all);
 * the spec sheet is one «Etiqueta: valor» per line.
 */

export type ColorDraft = { key: string; name: string; hex: string; panel?: string; models: string[] };

export type ProductDraft = {
  id?: string;
  name: string;
  slug: string;
  description: string;
  price: string;
  active: boolean;
  sort: string;
  models: string;
  sizes: string;
  colors: ColorDraft[];
  photos: ShopPhoto[];
  specs: string;
  /** shop_categories.id, or null for «Sense categoria». */
  categoryId: string | null;
};

/** "XS, S ,,M" → ['XS', 'S', 'M'] (trimmed, no empties, no repeats). */
export function splitList(text: string): string[] {
  return [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))];
}

/** "Samarreta Rocobloc · Edició 2027!" → "samarreta-rocobloc-edicio-2027". */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function emptyDraft(sort: number): ProductDraft {
  return { name: '', slug: '', description: '', price: '', active: true, sort: String(sort), models: '', sizes: '', colors: [], photos: [], specs: '', categoryId: null };
}

export function draftFromProduct(p: ShopProduct): ProductDraft {
  const models = p.options.models ?? [];
  const inModel = (m: ShopModel, key: string) => !m.colors || m.colors.length === 0 || m.colors.includes(key);
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    price: centsToInput(p.priceCents),
    active: p.active,
    sort: String(p.sort),
    models: models.map((m) => m.name).join(', '),
    sizes: (p.options.sizes ?? []).join(', '),
    colors: (p.options.colors ?? []).map((c) => ({
      ...c,
      models: models.filter((m) => inModel(m, c.key)).map((m) => m.name),
    })),
    photos: p.photos,
    specs: p.specs.map(([k, v]) => `${k}: ${v}`).join('\n'),
    categoryId: p.categoryId ?? null,
  };
}

export type DraftResult = { ok: true; product: ProductInput } | { ok: false; error: string };

/** The form back as a product, or the i18n key of its first problem. */
export function draftToProduct(d: ProductDraft): DraftResult {
  const name = d.name.trim();
  if (!name) return { ok: false, error: 'shop.admin.errors.name' };
  const priceCents = parseEuros(d.price);
  if (priceCents === null || priceCents <= 0) return { ok: false, error: 'shop.admin.errors.price' };
  const slug = d.slug.trim() || slugify(name);
  if (!SLUG_RE.test(slug)) return { ok: false, error: 'shop.admin.errors.slug' };
  if (d.colors.some((c) => !c.name.trim() || !HEX_RE.test(c.hex.trim()))) return { ok: false, error: 'shop.admin.errors.color' };

  const modelNames = splitList(d.models);
  const used = new Set<string>();
  const colors: (ShopColor & { models: string[] })[] = d.colors.map((c) => {
    const base = c.key || slugify(c.name) || 'color';
    let key = base;
    for (let i = 2; used.has(key); i++) key = `${base}-${i}`;
    used.add(key);
    return { key, name: c.name.trim(), hex: c.hex.trim(), ...(c.panel ? { panel: c.panel } : null), models: c.models.filter((m) => modelNames.includes(m)) };
  });
  const options: ShopOptions = {};
  if (modelNames.length > 0) {
    options.models = modelNames.map((m) => ({
      name: m,
      colors: colors.filter((c) => c.models.length === 0 || c.models.includes(m)).map((c) => c.key),
    }));
  }
  if (colors.length > 0) options.colors = colors.map(({ models: _models, ...c }) => c);
  const sizes = splitList(d.sizes);
  if (sizes.length > 0) options.sizes = sizes;

  const specs: ShopSpec[] = d.specs
    .split('\n')
    .map((line) => {
      const i = line.indexOf(':');
      return i > 0 ? ([line.slice(0, i).trim(), line.slice(i + 1).trim()] as ShopSpec) : null;
    })
    .filter((s): s is ShopSpec => !!s && s[0] !== '');
  const keys = new Set(colors.map((c) => c.key));
  const photos = d.photos.map((p) => ({ path: p.path, color: p.color && keys.has(p.color) ? p.color : null }));
  const sort = Number.parseInt(d.sort, 10);

  return {
    ok: true,
    product: {
      ...(d.id ? { id: d.id } : null),
      slug,
      name,
      description: d.description.trim(),
      priceCents,
      active: d.active,
      sort: Number.isFinite(sort) ? sort : 0,
      options,
      photos,
      specs,
      categoryId: d.categoryId,
    },
  };
}
