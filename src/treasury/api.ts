import * as DocumentPicker from 'expo-document-picker';

import { utcToMadridParts } from '@/events/dates';
import { supabase } from '@/lib/supabase';
import { choiceOf } from '@/membership/licences';
import { compressImage } from '@/sortides/photos';

import type { FeePayment, ManualCategory, Movement, MovementKind, ShopSale, TreasuryStart } from './ledger';

/**
 * Treasury data access. Every table, function and the receipts bucket are admin-only in the
 * database (RLS + column grants); these calls fail for anyone else.
 */

export class TreasuryError extends Error {
  constructor(public readonly key: string) {
    super(key);
    this.name = 'TreasuryError';
  }
}

function raise(error: { code?: string; message?: string } | null): void {
  if (!error) return;
  if (error.code === '42501' || error.message?.includes('not allowed')) throw new TreasuryError('treasury.errors.notAllowed');
  throw new TreasuryError('common.error');
}

const BUCKET = 'treasury-receipts';
const RECEIPT_PHOTO_MAX_SIDE = 2000;
const SIGNED_URL_SECONDS = 60 * 60;

const MOVEMENT_COLUMNS =
  'id, occurred_on, kind, amount_cents, concept, category, event_id, notes, receipt_path, updated_at, ' +
  'event:events(title), updater:profiles!treasury_movements_updated_by_fkey(full_name)';

type MovementRow = {
  id: string;
  occurred_on: string;
  kind: string;
  amount_cents: number;
  concept: string;
  category: string;
  event_id: string | null;
  notes: string;
  receipt_path: string | null;
  updated_at: string;
  event: { title: string } | null;
  updater: { full_name: string } | null;
};

function toMovement(r: MovementRow): Movement {
  return {
    id: r.id,
    date: r.occurred_on,
    kind: r.kind as MovementKind,
    amountCents: r.amount_cents,
    concept: r.concept,
    category: r.category as ManualCategory,
    eventId: r.event_id,
    eventTitle: r.event?.title ?? null,
    notes: r.notes,
    receiptPath: r.receipt_path,
    updatedAt: r.updated_at,
    updatedBy: r.updater?.full_name ?? null,
  };
}

/** Every movement (a club has a few hundred a year at most: the balance needs them all). */
export async function listMovements(): Promise<Movement[]> {
  const { data, error } = await supabase
    .from('treasury_movements')
    .select(MOVEMENT_COLUMNS)
    .order('occurred_on')
    .order('created_at');
  raise(error);
  return ((data ?? []) as unknown as MovementRow[]).map(toMovement);
}

/**
 * Every member fee paid, one per payment, with who paid it (admins only). Online payments carry
 * the licence part collected for the federation, which is not in amountCents (club income).
 */
export async function listFeeIncome(): Promise<FeePayment[]> {
  const { data, error } = await supabase.rpc('treasury_fee_income');
  raise(error);
  return (data ?? []).map((r) => {
    const choice = choiceOf(r.licence_federation, r.licence_code);
    return {
      date: r.paid_on,
      feeYear: r.fee_year,
      amountCents: r.amount_cents,
      member: { id: r.user_id, name: r.member_name, avatarPath: r.avatar_path },
      viaStripe: r.via_stripe,
      handlingCents: r.handling_cents,
      licence: choice && r.licence_cents ? { ...choice, cents: r.licence_cents } : null,
    };
  });
}

/**
 * Every paid Botiga order as income, on its payment day (admins only). Empty where the shop is not
 * in the database yet (a preview against an older schema).
 */
export async function listShopIncome(): Promise<ShopSale[]> {
  const { data, error } = await supabase.rpc('treasury_shop_income');
  if (error && (['PGRST202', 'PGRST205', '42883', '42P01'].includes(error.code ?? '') || /does not exist|schema cache/i.test(error.message ?? ''))) return [];
  raise(error);
  return (data ?? []).map((r) => ({
    date: r.paid_on,
    orderId: r.order_id,
    orderNumber: r.order_number,
    buyerName: r.buyer_name,
    buyerAvatarPath: r.buyer_avatar_path ?? null,
    amountCents: Number(r.amount_cents),
  }));
}

export async function getTreasuryStart(): Promise<TreasuryStart | null> {
  const { data, error } = await supabase.from('treasury_settings').select('start_year, opening_balance_cents').maybeSingle();
  raise(error);
  return data ? { year: data.start_year, openingCents: data.opening_balance_cents } : null;
}

export async function setTreasuryStart(start: TreasuryStart): Promise<void> {
  const values = { start_year: start.year, opening_balance_cents: start.openingCents };
  const { data, error } = await supabase.from('treasury_settings').update(values).eq('id', true).select('id');
  raise(error);
  if (data && data.length > 0) return;
  const { error: insertError } = await supabase.from('treasury_settings').insert(values);
  raise(insertError);
}

export type MovementInput = {
  date: string;
  kind: MovementKind;
  amountCents: number;
  concept: string;
  category: ManualCategory;
  eventId: string | null;
  notes: string;
  receiptPath: string | null;
};

function toRow(m: MovementInput) {
  return {
    occurred_on: m.date,
    kind: m.kind,
    amount_cents: m.amountCents,
    concept: m.concept.trim(),
    category: m.category,
    event_id: m.eventId,
    notes: m.notes.trim(),
    receipt_path: m.receiptPath,
  };
}

export async function addMovement(m: MovementInput): Promise<void> {
  const { error } = await supabase.from('treasury_movements').insert(toRow(m));
  raise(error);
}

export async function updateMovement(id: string, m: MovementInput): Promise<void> {
  const { error } = await supabase.from('treasury_movements').update(toRow(m)).eq('id', id);
  raise(error);
}

/** Deletes a movement, then (best effort) its receipt file. */
export async function deleteMovement(m: Pick<Movement, 'id' | 'receiptPath'>): Promise<void> {
  const { error } = await supabase.from('treasury_movements').delete().eq('id', m.id);
  raise(error);
  if (m.receiptPath) await removeReceipt(m.receiptPath);
}

/** Removes a receipt file; an orphaned file is harmless (admins only), so errors are ignored. */
export async function removeReceipt(path: string): Promise<void> {
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {
    // ignore
  }
}

export type ReceiptFile = { uri: string; mimeType?: string; file?: Blob };

/** PDF or photo from the device (on web, the browser's file picker). null when cancelled. */
export async function pickReceipt(): Promise<ReceiptFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    multiple: false,
    copyToCacheDirectory: true,
    base64: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, mimeType: asset.mimeType, file: asset.file } : null;
}

/** Uploads a receipt (photos compressed to JPEG) under <year>/ and returns its path. */
export async function uploadReceipt(year: number, file: ReceiptFile): Promise<string> {
  const mime = file.mimeType ?? (/\.pdf(?:[?#].*)?$/i.test(file.uri) ? 'application/pdf' : '');
  if (mime !== 'application/pdf' && !mime.startsWith('image/')) throw new TreasuryError('treasury.receipt.badType');
  const isPdf = mime === 'application/pdf';
  const body = isPdf
    ? (file.file ?? (await (await fetch(file.uri)).arrayBuffer()))
    : await compressImage(file.uri, RECEIPT_PHOTO_MAX_SIDE);
  // Never the user's file name: accents and spaces break storage keys.
  const path = `${year}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${isPdf ? 'pdf' : 'jpg'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: isPdf ? 'application/pdf' : 'image/jpeg' });
  if (error) throw new TreasuryError('treasury.receipt.uploadError');
  return path;
}

/** Signed URL (1 hour) to open a receipt; null when it cannot be signed. */
export async function receiptUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export type LinkableEvent = { id: string; title: string; date: string };

/** Events an income or expense can be linked to (newest first). */
export async function listLinkableEvents(): Promise<LinkableEvent[]> {
  const { data, error } = await supabase.from('events').select('id, title, starts_at').order('starts_at', { ascending: false }).limit(500);
  raise(error);
  return (data ?? []).map((e) => ({ id: e.id, title: e.title, date: utcToMadridParts(e.starts_at).date }));
}
