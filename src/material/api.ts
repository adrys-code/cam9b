import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { siteAsset } from '@/lib/siteAsset';
import { supabase } from '@/lib/supabase';

import { matches } from './search';
import { CLOSED_STATUSES, OPEN_STATUSES, type GearItem, type GearItemInput, type GearReservation, type GearStatus } from './types';

export class GearError extends Error {
  constructor(public readonly key: string) {
    super(key);
    this.name = 'GearError';
  }
}

const ERRORS: [string, string][] = [
  ['not allowed', 'material.errors.notAllowed'],
  ['not enough', 'material.errors.notEnough'],
  ['invalid dates', 'material.errors.invalidDates'],
  ['invalid quantity', 'material.errors.invalidQuantity'],
  ['invalid state', 'material.errors.invalidState'],
  ['archived', 'material.errors.archived'],
  ['open reservations', 'material.errors.openReservations'],
  ['not archived', 'material.errors.notArchived'],
  ['not found', 'material.errors.notFound'],
];

function raise(error: { code?: string; message?: string } | null): void {
  if (!error) return;
  const match = ERRORS.find(([message]) => error.message === message);
  if (match) throw new GearError(match[1]);
  if (error.code === '42501') throw new GearError('material.errors.notAllowed');
  // The only unique column an admin writes: gear_items.catalog_key.
  if (error.code === '23505') throw new GearError('material.errors.catalogKeyTaken');
  throw new GearError('common.error');
}

// Notices (email + push) are best-effort and go out in the background: the database state is
// the source of truth, so the screen doesn't wait for the Edge Function (several seconds).
// A booking of several items sends its ids together: the admins get one notice for all of them.
async function notify(reservation: string | string[], kind: 'reserved' | 'incident' | 'returned'): Promise<void> {
  const body = Array.isArray(reservation) ? { reservationIds: reservation, kind } : { reservationId: reservation, kind };
  try {
    void supabase.functions.invoke('notify-gear', { body }).catch(() => undefined);
  } catch {
    // ignore
  }
}

// ---- Inventory ----

// prettier-ignore
export const ITEM_COLUMNS = 'id, name, category, photo_path, total_qty, notes, archived, created_at, updated_at, catalog_key';

/** Members only (RLS): anyone else gets an empty list. Archived items only when asked (admin). */
export async function listItems(includeArchived = false): Promise<GearItem[]> {
  let q = supabase.from('gear_items').select(ITEM_COLUMNS);
  if (!includeArchived) q = q.eq('archived', false);
  const { data, error } = await q.order('category', { ascending: true }).order('name', { ascending: true });
  raise(error);
  return data ?? [];
}

/** Free units per item id for a date range (YYYY-MM-DD, inclusive). Empty for non-members. */
export async function getAvailability(from: string, to: string): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc('gear_availability', { p_from: from, p_to: to });
  raise(error);
  return Object.fromEntries((data ?? []).map((r) => [r.item_id, r.available]));
}

export async function createItem(input: GearItemInput): Promise<string> {
  const { data, error } = await supabase
    .from('gear_items')
    .insert({ ...input, name: input.name.trim() })
    .select('id')
    .single();
  raise(error);
  if (!data) throw new GearError('common.error');
  return data.id;
}

export async function updateItem(id: string, patch: Partial<GearItemInput>): Promise<void> {
  const row = patch.name === undefined ? patch : { ...patch, name: patch.name.trim() };
  const { error } = await supabase.from('gear_items').update(row).eq('id', id);
  raise(error);
}

export async function archiveItem(id: string, archived: boolean): Promise<void> {
  const { error } = await supabase.from('gear_items').update({ archived }).eq('id', id);
  raise(error);
}

/** Every reservation of an item, past ones included (admins read them all). */
export async function countItemReservations(id: string): Promise<number> {
  const { count, error } = await supabase
    .from('gear_reservations')
    .select('id', { count: 'exact', head: true })
    .eq('item_id', id);
  raise(error);
  return count ?? 0;
}

/**
 * Deletes an archived item forever with its reservation history (admins only; refused while it has
 * open reservations). Then removes its photo from storage, best-effort: the item is already gone.
 */
export async function deleteItemForever(id: string): Promise<void> {
  const { data: photoPath, error } = await supabase.rpc('admin_delete_gear_item', { p_item: id });
  raise(error);
  // Site paths and URLs (seeded items) are not objects in the bucket.
  if (!photoPath || photoPath.startsWith('/') || /^https?:\/\//.test(photoPath)) return;
  try {
    await supabase.storage.from('gear-photos').remove([photoPath]);
  } catch {
    // ignore: an orphaned photo is harmless
  }
}

/** Compresses (width 1600 px, JPEG 0.7) and uploads under <userId>/ in gear-photos (admins only). */
export async function uploadGearPhoto(userId: string, uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri).resize({ width: 1600 });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  const body = await (await fetch(saved.uri)).arrayBuffer();
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('gear-photos').upload(path, body, { contentType: 'image/jpeg' });
  raise(error);
  return path;
}

/** Public URL of a gear photo. Absolute URLs pass; site paths (/seed/…) load from the website in the app. */
export function gearPhotoUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('/') || /^https?:\/\//.test(path)) return siteAsset(path);
  return supabase.storage.from('gear-photos').getPublicUrl(path).data.publicUrl;
}

// ---- Reservations ----

/** Reserves units for [from, to] (YYYY-MM-DD) and tells the admins. Returns the reservation id. */
export async function reserveGear(itemId: string, qty: number, from: string, to: string): Promise<string> {
  const { data, error } = await supabase.rpc('reserve_gear', { p_item: itemId, p_qty: qty, p_from: from, p_to: to });
  raise(error);
  if (!data) throw new GearError('common.error');
  await notify(data, 'reserved');
  return data;
}

/** One line of a booking: how many units of an item. */
export type BookingLine = { itemId: string; qty: number };

/**
 * Reserves every line for [from, to] (YYYY-MM-DD) in one go, all or nothing, and tells the admins
 * once for the whole booking. Returns the reservation ids, in the order of `lines`.
 */
export async function reserveGearMany(lines: BookingLine[], from: string, to: string): Promise<string[]> {
  if (lines.length === 0) throw new GearError('material.errors.invalidQuantity');
  const { data, error } = await supabase.rpc('reserve_gear_many', {
    p_items: lines.map((l) => ({ item: l.itemId, qty: l.qty })),
    p_from: from,
    p_to: to,
  });
  raise(error);
  if (!data?.length) throw new GearError('common.error');
  await notify(data, 'reserved');
  return data;
}

// Readable columns only: the notified_* / last_reminded_at bookkeeping is not granted to clients.
// prettier-ignore
const MY_RESERVATION_COLUMNS = 'id, item_id, user_id, qty, pickup_date, return_date, status, incident, picked_up_at, returned_at, created_at, gear_items(name, photo_path)';
// prettier-ignore
const OPEN_RESERVATION_COLUMNS = 'id, item_id, user_id, qty, pickup_date, return_date, status, incident, picked_up_at, returned_at, created_at, gear_items(name, photo_path), profiles(full_name, avatar_path)';

type Embedded = {
  gear_items: { name: string; photo_path?: string | null } | null;
  profiles?: { full_name: string; avatar_path: string | null } | null;
};

function flatten<T extends Embedded>({ gear_items, profiles, ...r }: T): Omit<T, keyof Embedded> & {
  item_name: string;
  member_name: string | null;
  member_avatar_path: string | null;
  item_photo_path: string | null;
} {
  return {
    ...r,
    item_name: gear_items?.name ?? '',
    member_name: profiles?.full_name ?? null,
    member_avatar_path: profiles?.avatar_path ?? null,
    item_photo_path: gear_items?.photo_path ?? null,
  };
}

/** The caller's reservations, open ones first (status enum order), then by pickup date. */
export async function listMyReservations(): Promise<GearReservation[]> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return [];
  const { data, error } = await supabase
    .from('gear_reservations')
    .select(MY_RESERVATION_COLUMNS)
    .eq('user_id', userId)
    .order('status', { ascending: true })
    .order('pickup_date', { ascending: false });
  raise(error);
  return (data ?? []).map(flatten);
}

/** Admin: every reserved or picked-up reservation with item and member, by return date. */
export async function listOpenReservations(): Promise<GearReservation[]> {
  const { data, error } = await supabase
    .from('gear_reservations')
    .select(OPEN_RESERVATION_COLUMNS)
    .in('status', OPEN_STATUSES)
    .order('return_date', { ascending: true });
  raise(error);
  return (data ?? []).map(flatten);
}

// prettier-ignore
const HISTORY_COLUMNS = 'id, item_id, user_id, qty, pickup_date, return_date, status, incident, picked_up_at, returned_at, created_at, gear_items(name, photo_path)';

export type HistoryQuery = {
  offset: number;
  limit: number;
  /** Only this item; null or omitted = every item. */
  itemId?: string | null;
  /** Part of the item's or the member's name (case- and accent-insensitive); empty = all. */
  search?: string;
  /** Which statuses to list; the finished ones (returned, cancelled) by default. */
  statuses?: GearStatus[];
};

export type HistoryPage = { rows: GearReservation[]; hasMore: boolean };

/**
 * Items and members whose name contains `search`, folded on the client: Postgres `ilike` is not
 * accent-insensitive and the club is small (a few dozen items, a few hundred members).
 */
async function matchingIds(search: string): Promise<{ items: string[]; people: string[] }> {
  const [items, people] = await Promise.all([
    supabase.from('gear_items').select('id, name'),
    // Only members who ever reserved: keeps the `user_id.in.(…)` list (and the URL) short.
    supabase
      .from('profiles')
      .select('id, full_name, gear_reservations!inner(id)')
      .limit(1, { referencedTable: 'gear_reservations' }),
  ]);
  raise(items.error);
  raise(people.error);
  return {
    items: (items.data ?? []).filter((i) => matches(i.name, search)).map((i) => i.id),
    people: (people.data ?? []).filter((p) => matches(p.full_name, search)).map((p) => p.id),
  };
}

/**
 * Admin: returned and cancelled reservations, newest first (pickup date; cancelled ones keep no
 * timestamp), `limit` at a time from `offset`. One extra row is asked for to know if there are more.
 */
export async function listReservationHistory({
  offset,
  limit,
  itemId,
  search = '',
  statuses = CLOSED_STATUSES,
}: HistoryQuery): Promise<HistoryPage> {
  let or: string | null = null;
  if (search.trim()) {
    const { items, people } = await matchingIds(search);
    if (items.length === 0 && people.length === 0) return { rows: [], hasMore: false };
    const parts = [items.length ? `item_id.in.(${items.join(',')})` : '', people.length ? `user_id.in.(${people.join(',')})` : ''];
    or = parts.filter(Boolean).join(',');
  }
  let q = supabase
    .from('gear_reservations')
    .select(`${HISTORY_COLUMNS}, profiles(full_name, avatar_path)`)
    .in('status', statuses);
  if (itemId) q = q.eq('item_id', itemId);
  if (or) q = q.or(or);
  const { data, error } = await q
    .order('pickup_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + limit);
  raise(error);
  const rows = ((data ?? []) as unknown as Parameters<typeof flatten>[0][]).map(flatten) as GearReservation[];
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}

/**
 * Admin "Per material": every reservation of one item, open and finished, newest first (pickup
 * date), `limit` at a time from `offset`: who had it, and when, if the gear comes back damaged.
 */
export function listItemReservations({
  itemId,
  offset,
  limit,
}: {
  itemId: string;
  offset: number;
  limit: number;
}): Promise<HistoryPage> {
  return listReservationHistory({ offset, limit, itemId, statuses: [...OPEN_STATUSES, ...CLOSED_STATUSES] });
}

/** The day before a 'YYYY-MM-DD' day. */
function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Admin calendar: returned reservations that may have held units within [from, to] (YYYY-MM-DD).
 * A late return runs past its return date, so `returned_at` counts too (a day early: Madrid is
 * ahead of UTC); the calendar keeps the exact days.
 */
export async function listReturnedBetween(from: string, to: string): Promise<GearReservation[]> {
  const { data, error } = await supabase
    .from('gear_reservations')
    .select(OPEN_RESERVATION_COLUMNS)
    .eq('status', 'returned')
    .lte('pickup_date', to)
    .or(`return_date.gte.${from},returned_at.gte.${dayBefore(from)}`);
  raise(error);
  return (data ?? []).map(flatten);
}

export async function pickUp(id: string): Promise<void> {
  const { error } = await supabase.rpc('pick_up_gear', { p_res: id });
  raise(error);
}

/** Marks as returned and tells the admins (with the incident, when there is one). */
export async function returnGear(id: string, incident: string | null): Promise<void> {
  const text = incident?.trim() || null;
  const { error } = await supabase.rpc('return_gear', { p_res: id, p_incident: text as string });
  raise(error);
  await notify(id, text ? 'incident' : 'returned');
}

export async function cancelReservation(id: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_gear', { p_res: id });
  raise(error);
}

/** Still out (reserved or picked up) after its return date. `today` is YYYY-MM-DD. */
export function isOverdue(r: { status: GearStatus; return_date: string }, today: string): boolean {
  return OPEN_STATUSES.includes(r.status) && r.return_date < today;
}
