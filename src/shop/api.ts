import { siteAsset } from '@/lib/siteAsset';
import { supabase } from '@/lib/supabase';
import { compressImage, pickPhotos } from '@/sortides/photos';

import { productFromRow, type CartItem, type ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';
import type { ShopCategory } from './categories';
import type { Order, OrderLine, OrderStatus } from './orders';

export type { CartItem, ShopProduct } from '../../supabase/functions/_shared/shopCatalogue';

/**
 * Botiga data access. Products and the pickup texts are public; the cart and orders are the
 * user's own (RLS); admins read every order and change products, prices and settings. Payment and
 * order creation happen only in the Edge Function shop-checkout.
 *
 * Every read tolerates a database without the shop yet (a PR preview runs against production
 * before the migration lands): a missing table or function reads as empty.
 */

export class ShopError extends Error {
  constructor(public readonly key: string) {
    super(key);
    this.name = 'ShopError';
  }
}

type PgError = { code?: string; message?: string } | null;

/** The table or function does not exist (yet) in this database. */
export const isMissing = (e: PgError) =>
  !!e && (['PGRST205', 'PGRST202', '42P01', '42883'].includes(e.code ?? '') || /does not exist|schema cache/i.test(e.message ?? ''));

function raise(error: PgError): void {
  if (!error) return;
  if (error.code === '42501' || error.message?.includes('not allowed')) throw new ShopError('shop.errors.notAllowed');
  throw new ShopError('common.error');
}

const LEGACY_PRODUCT_COLUMNS = 'id, slug, name, description, price_cents, active, sort, options, photos, specs';
const PRODUCT_COLUMNS = `${LEGACY_PRODUCT_COLUMNS}, category_id`;
const BUCKET = 'shop-photos';

/** shop_products.category_id is not there yet (a preview against a database without the categories migration). */
const noCategoryColumn = (e: PgError) => !!e && (e.code === '42703' || /category_id/.test(e.message ?? ''));

type ProductRow = Parameters<typeof productFromRow>[0];

/** Selects products with their category, or without it on a database that has none yet. */
async function selectProducts<T>(run: (columns: string) => PromiseLike<{ data: unknown; error: PgError }>): Promise<{ data: T | null; error: PgError }> {
  let r = await run(PRODUCT_COLUMNS);
  if (noCategoryColumn(r.error)) r = await run(LEGACY_PRODUCT_COLUMNS);
  return { data: r.data as T | null, error: r.error };
}

/** A product photo: a site file (/productes/…, the seeded ones: not under /botiga, whose /botiga/:slug rewrite would catch them) or an admin upload in shop-photos. */
export function shopPhotoUrl(path: string): string {
  if (path.startsWith('/') || /^https?:\/\//.test(path)) return siteAsset(path);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** The catalogue in its order. Visitors get the active products; admins (RLS) get them all. */
export async function listProducts(): Promise<ShopProduct[]> {
  const { data, error } = await selectProducts<ProductRow[]>((c) => supabase.from('shop_products').select(c).order('sort').order('name'));
  if (isMissing(error)) return [];
  raise(error);
  return (data ?? []).map(productFromRow);
}

export async function getProduct(slug: string): Promise<ShopProduct | null> {
  const { data, error } = await selectProducts<ProductRow>((c) => supabase.from('shop_products').select(c).eq('slug', slug).maybeSingle());
  if (isMissing(error)) return null;
  raise(error);
  return data ? productFromRow(data) : null;
}

export type ProductInput = Omit<ShopProduct, 'id'> & { id?: string };

/** Creates or updates a product (admins only). Returns its id. */
export async function saveProduct(p: ProductInput, adminId: string): Promise<string> {
  const row = {
    slug: p.slug,
    name: p.name.trim(),
    description: p.description.trim(),
    price_cents: p.priceCents,
    active: p.active,
    sort: p.sort,
    options: p.options,
    photos: p.photos,
    specs: p.specs,
    ...(p.categoryId !== undefined ? { category_id: p.categoryId } : null),
    updated_by: adminId,
    updated_at: new Date().toISOString(),
  };
  if (p.id) {
    const { error } = await supabase.from('shop_products').update(row).eq('id', p.id);
    if (error?.code === '23505') throw new ShopError('shop.admin.errors.slugTaken');
    raise(error);
    return p.id;
  }
  const { data, error } = await supabase.from('shop_products').insert(row).select('id').single();
  if (error?.code === '23505') throw new ShopError('shop.admin.errors.slugTaken');
  raise(error);
  return data!.id;
}

// ---------------------------------------------------------------------------------------------
// Categories (everyone reads; admins write)
// ---------------------------------------------------------------------------------------------

type CategoryRow = { id: string; slug: string; name: string; name_es: string | null; sort: number };
const toCategory = (r: CategoryRow): ShopCategory => ({ id: r.id, slug: r.slug, name: r.name, nameEs: r.name_es, sort: r.sort });

/** The categories in their order ([] on a database without them yet). */
export async function listCategories(): Promise<ShopCategory[]> {
  const { data, error } = await supabase.from('shop_categories').select('id, slug, name, name_es, sort').order('sort').order('name');
  if (isMissing(error)) return [];
  raise(error);
  return ((data ?? []) as CategoryRow[]).map(toCategory);
}

export type CategoryInput = { id?: string; slug: string; name: string; nameEs: string; sort: number };

/** Creates a category or renames one (a rename keeps its slug, so shared links keep working). Admins only. */
export async function saveCategory(c: CategoryInput, adminId: string): Promise<void> {
  const names = { name: c.name.trim(), name_es: c.nameEs.trim() || null, updated_by: adminId, updated_at: new Date().toISOString() };
  const { error } = c.id
    ? await supabase.from('shop_categories').update(names).eq('id', c.id)
    : await supabase.from('shop_categories').insert({ ...names, slug: c.slug, sort: c.sort });
  if (error?.code === '23505') throw new ShopError('shop.admin.categories.errors.taken');
  raise(error);
}

/** Saves new sorts (moving a category up or down). Admins only. */
export async function setCategorySorts(sorts: { id: string; sort: number }[], adminId: string): Promise<void> {
  for (const s of sorts) {
    const { error } = await supabase.from('shop_categories').update({ sort: s.sort, updated_by: adminId, updated_at: new Date().toISOString() }).eq('id', s.id);
    raise(error);
  }
}

/** Deletes a category; its products stay, with no category (on delete set null). Admins only. */
export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from('shop_categories').delete().eq('id', id);
  raise(error);
}

/** Lets an admin pick photos, compresses and uploads them; returns their paths in shop-photos. */
export async function uploadProductPhotos(limit = 6): Promise<string[]> {
  const uris = await pickPhotos(limit);
  const paths: string[] = [];
  for (const uri of uris) {
    const body = await compressImage(uri, 1600);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' });
    if (error) throw new ShopError('shop.admin.errors.upload');
    paths.push(path);
  }
  return paths;
}

// ---------------------------------------------------------------------------------------------
// Pickup texts
// ---------------------------------------------------------------------------------------------

export type ShopSettings = {
  pickupPlace: string;
  pickupHours: { ca: string; es: string };
  leadTime: { ca: string; es: string };
};

export const DEFAULT_SETTINGS: ShopSettings = {
  pickupPlace: 'La Masia de la Guineueta',
  pickupHours: { ca: 'Dimecres de 19 a 21 h', es: 'Miércoles de 19 a 21 h' },
  leadTime: { ca: 'unes 3–4 setmanes', es: 'unas 3–4 semanas' },
};

export async function getShopSettings(): Promise<ShopSettings> {
  const { data, error } = await supabase.from('shop_settings').select('*').maybeSingle();
  if (error || !data) return DEFAULT_SETTINGS;
  return {
    pickupPlace: data.pickup_place,
    pickupHours: { ca: data.pickup_hours_ca, es: data.pickup_hours_es },
    leadTime: { ca: data.lead_time_ca, es: data.lead_time_es },
  };
}

export async function saveShopSettings(s: ShopSettings, adminId: string): Promise<void> {
  const { error } = await supabase
    .from('shop_settings')
    .update({
      pickup_place: s.pickupPlace.trim(),
      pickup_hours_ca: s.pickupHours.ca.trim(),
      pickup_hours_es: s.pickupHours.es.trim(),
      lead_time_ca: s.leadTime.ca.trim(),
      lead_time_es: s.leadTime.es.trim(),
      updated_by: adminId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', true);
  raise(error);
}

// ---------------------------------------------------------------------------------------------
// Handling fee («Despeses de gestió»: set in Admin › Botiga, charged on every order paid online)
// ---------------------------------------------------------------------------------------------

/** The handling fee added to an order (cents, 0 = none). Anyone may read it; 0 if it cannot be read. */
export async function getShopHandlingFee(): Promise<number> {
  const { data, error } = await supabase.rpc('shop_handling_fee');
  if (error || typeof data !== 'number' || !Number.isInteger(data) || data < 0) return 0;
  return data;
}

// ---------------------------------------------------------------------------------------------
// Cart (the signed-in user's own rows)
// ---------------------------------------------------------------------------------------------

export type CartLine = CartItem & { product: ShopProduct | null };

const sameVariant = (a: CartItem) => ({ product_id: a.productId, model: a.model, color: a.color, size: a.size });

export async function listCart(): Promise<CartLine[]> {
  const { data, error } = await supabase.from('shop_cart_items').select('product_id, model, color, size, quantity').order('added_at');
  if (isMissing(error)) return [];
  raise(error);
  const items = (data ?? []).map((r) => ({ productId: r.product_id, model: r.model, color: r.color, size: r.size, quantity: r.quantity }));
  if (items.length === 0) return [];
  const ids = [...new Set(items.map((i) => i.productId))];
  const { data: products, error: pError } = await selectProducts<ProductRow[]>((c) => supabase.from('shop_products').select(c).in('id', ids));
  raise(pError);
  const byId = new Map((products ?? []).map((p) => [p.id, productFromRow(p)]));
  return items.map((i) => ({ ...i, product: byId.get(i.productId) ?? null }));
}

export async function addToCart(item: CartItem): Promise<void> {
  const { error } = await supabase.rpc('shop_cart_add', {
    p_product: item.productId,
    p_model: item.model,
    p_color: item.color,
    p_size: item.size,
    p_quantity: item.quantity,
  });
  raise(error);
}

export async function setCartQuantity(item: CartItem, quantity: number): Promise<void> {
  const { error } = await supabase.from('shop_cart_items').update({ quantity }).match(sameVariant(item));
  raise(error);
}

export async function removeFromCart(item: CartItem): Promise<void> {
  const { error } = await supabase.from('shop_cart_items').delete().match(sameVariant(item));
  raise(error);
}

// ---------------------------------------------------------------------------------------------
// Checkout and orders
// ---------------------------------------------------------------------------------------------

/**
 * Asks shop-checkout for a payment page for the cart. Errors carry an i18n key: the cart changed
 * (`shop.checkout.unavailable` / `invalid`), an earlier payment was just made (`paid` /
 * `processing`), payments are off or failing (`error`).
 */
export async function startShopCheckout(): Promise<{ url: string; orderId: string }> {
  const { data, error } = await supabase.functions.invoke('shop-checkout', { body: {} });
  if (!error && typeof data?.url === 'string') return { url: data.url, orderId: data.orderId };
  let code = '';
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === 'function') {
    code = ((await ctx.json().catch(() => ({}))) as { error?: string }).error ?? '';
  }
  const known = ['empty', 'unavailable', 'invalid', 'paid', 'processing'];
  throw new ShopError(`shop.checkout.errors.${known.includes(code) ? code : 'error'}`);
}

const ORDER_COLUMNS =
  'id, number, user_id, buyer_name, status, total_cents, handling_cents, created_at, paid_at, ordered_at, ready_at, picked_up_at';
const LINE_COLUMNS = 'order_id, product_id, product_name, model, color, color_name, size, photo, quantity, unit_price_cents';

type OrderRow = {
  id: string;
  number: number;
  user_id: string | null;
  buyer_name: string;
  status: string;
  total_cents: number;
  handling_cents: number;
  created_at: string;
  paid_at: string | null;
  ordered_at: string | null;
  ready_at: string | null;
  picked_up_at: string | null;
};
type LineRow = {
  order_id: string;
  product_id: string | null;
  product_name: string;
  model: string;
  color: string;
  color_name: string;
  size: string;
  photo: string | null;
  quantity: number;
  unit_price_cents: number;
};

function toLine(l: LineRow): OrderLine {
  return {
    productId: l.product_id,
    productName: l.product_name,
    model: l.model,
    color: l.color,
    colorName: l.color_name,
    size: l.size,
    photo: l.photo,
    quantity: l.quantity,
    unitPriceCents: l.unit_price_cents,
  };
}

async function withLines(rows: OrderRow[], roles?: Map<string, string>): Promise<Order[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase.from('shop_order_lines').select(LINE_COLUMNS).in('order_id', rows.map((r) => r.id));
  raise(error);
  const lines = new Map<string, OrderLine[]>();
  for (const l of (data ?? []) as LineRow[]) lines.set(l.order_id, [...(lines.get(l.order_id) ?? []), toLine(l)]);
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    userId: r.user_id,
    buyerName: r.buyer_name,
    buyerRole: r.user_id ? (roles?.get(r.user_id) ?? null) : null,
    status: r.status as OrderStatus,
    totalCents: r.total_cents,
    handlingCents: r.handling_cents ?? 0,
    createdAt: r.created_at,
    paidAt: r.paid_at,
    orderedAt: r.ordered_at,
    readyAt: r.ready_at,
    pickedUpAt: r.picked_up_at,
    lines: lines.get(r.id) ?? [],
  }));
}

/** One of the user's orders (or any, for admins); null when it is not theirs or does not exist. */
export async function getOrder(id: string): Promise<Order | null> {
  const { data, error } = await supabase.from('shop_orders').select(ORDER_COLUMNS).eq('id', id).maybeSingle();
  if (isMissing(error) || error?.code === '22P02') return null;
  raise(error);
  return data ? (await withLines([data as OrderRow]))[0] : null;
}

/** The signed-in user's orders. */
export async function listMyOrders(userId: string): Promise<Order[]> {
  const { data, error } = await supabase.from('shop_orders').select(ORDER_COLUMNS).eq('user_id', userId).order('created_at', { ascending: false });
  if (isMissing(error)) return [];
  raise(error);
  return withLines((data ?? []) as OrderRow[]);
}

/** Every order that got as far as a payment (admins only), with each buyer's current role. */
export async function listAllOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from('shop_orders')
    .select(ORDER_COLUMNS)
    .in('status', ['processing', 'paid', 'ordered', 'ready', 'picked_up'])
    .order('number', { ascending: false })
    .limit(1000);
  if (isMissing(error)) return [];
  raise(error);
  const rows = (data ?? []) as OrderRow[];
  const users = [...new Set(rows.flatMap((r) => (r.user_id ? [r.user_id] : [])))];
  const roles = new Map<string, string>();
  if (users.length > 0) {
    const { data: profiles } = await supabase.from('profiles').select('id, role').in('id', users);
    for (const p of profiles ?? []) roles.set(p.id, p.role);
  }
  return withLines(rows, roles);
}

/**
 * Moves orders one step forward (admins only) and, for «llesta» and «recollida», emails the
 * buyers (best effort: the step is saved either way). Returns how many changed.
 */
export async function advanceOrders(ids: string[], status: 'ordered' | 'ready' | 'picked_up'): Promise<number> {
  if (ids.length === 0) return 0;
  const { data, error } = await supabase.rpc('shop_set_status', { p_ids: ids, p_status: status });
  raise(error);
  const changed = (data ?? []) as string[];
  if (changed.length > 0 && status !== 'ordered') {
    try {
      await supabase.functions.invoke('notify-shop', { body: { orderIds: changed, kind: status } });
    } catch {
      // The buyer still sees it in «Les meves comandes».
    }
  }
  return changed.length;
}
