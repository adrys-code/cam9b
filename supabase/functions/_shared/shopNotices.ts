// Deno-only (talks to the database, sends mail and pushes): excluded from the app's tsconfig, like
// mailer.ts. The Botiga's notices: «Comanda rebuda» to the buyer and «<buyer> · Nova comanda» to the admins
// when an order is paid (stripe-webhook), «Ja pots recollir» / «Comanda recollida» to the buyer
// when an admin marks it ready / picked up (notify-shop). Each notice is claimed once per order
// (shop_orders.<kind>_notified_at), so retries never send it twice.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import { ADMIN_RECIPIENT_COLUMNS, adminChannels } from './adminNotices.ts';
import { send } from './mailer.ts';
import { pushToUser } from './pushSender.ts';
import { buildShopEmail, shopNoticeRoute, type ShopEmailData, type ShopEmailKind } from './shopEmail.ts';

const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://cam9b.pages.dev';
// Admin-uploaded product photos are public in the shop-photos bucket.
const PHOTO_STORAGE_URL = `${(Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')}/storage/v1/object/public/shop-photos`;

type Notice = 'paid' | 'ready' | 'picked_up';
const CLAIM: Record<Notice, string> = { paid: 'paid_notified_at', ready: 'ready_notified_at', picked_up: 'picked_up_notified_at' };
const STATUSES: Record<Notice, string[]> = { paid: ['paid', 'ordered', 'ready', 'picked_up'], ready: ['ready'], picked_up: ['picked_up'] };

/** Claims the notice (null → now) while the order is in the right state; false when someone else did. */
async function claim(admin: SupabaseClient, orderId: string, notice: Notice): Promise<boolean> {
  const { data, error } = await admin
    .from('shop_orders')
    .update({ [CLAIM[notice]]: new Date().toISOString() })
    .eq('id', orderId)
    .is(CLAIM[notice], null)
    .in('status', STATUSES[notice])
    .select('id');
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

async function load(admin: SupabaseClient, orderId: string) {
  const [{ data: order }, { data: lines }, { data: settings }] = await Promise.all([
    admin.from('shop_orders').select('id, number, user_id, buyer_name, total_cents, handling_cents').eq('id', orderId).single(),
    admin.from('shop_order_lines').select('product_name, model, color_name, size, photo, quantity, unit_price_cents').eq('order_id', orderId),
    admin.from('shop_settings').select('*').maybeSingle(),
  ]);
  if (!order) throw new Error(`order ${orderId} not found`);
  const buyer = order.user_id
    ? (await admin.from('profiles').select('full_name, language').eq('id', order.user_id).maybeSingle()).data
    : null;
  const email = order.user_id ? (await admin.auth.admin.getUserById(order.user_id)).data.user?.email ?? null : null;
  const data = (lang: string | null | undefined): ShopEmailData => ({
    orderNumber: order.number,
    buyerName: buyer?.full_name?.trim() || order.buyer_name || '',
    buyerEmail: email,
    photoStorageUrl: Deno.env.get('SUPABASE_URL') ? PHOTO_STORAGE_URL : undefined,
    lines: (lines ?? []).map((l) => ({
      productName: l.product_name,
      model: l.model,
      colorName: l.color_name,
      size: l.size,
      quantity: l.quantity,
      unitPriceCents: l.unit_price_cents,
      photo: l.photo,
    })),
    handlingCents: order.handling_cents ?? 0,
    totalCents: order.total_cents,
    pickupPlace: settings?.pickup_place ?? 'La Masia de la Guineueta',
    pickupHours: (lang === 'es' ? settings?.pickup_hours_es : settings?.pickup_hours_ca) ?? 'Dimecres de 19 a 21 h',
    leadTime: (lang === 'es' ? settings?.lead_time_es : settings?.lead_time_ca) ?? 'unes 3–4 setmanes',
  });
  return { order, buyer, email, data };
}

async function toBuyer(admin: SupabaseClient, orderId: string, kind: ShopEmailKind, tag: string) {
  const { order, buyer, email, data } = await load(admin, orderId);
  const m = buildShopEmail(kind, buyer?.language, data(buyer?.language), SITE_URL);
  await Promise.all([
    email ? send([email], m.subject, m.text, tag, m.html) : null,
    order.user_id ? pushToUser(admin, order.user_id, m.subject, shopNoticeRoute(kind), tag) : null,
  ]);
  return { load: { order, data } };
}

/** «Comanda rebuda» (buyer) and «Nova comanda» (admins who want admin emails / pushes). Once per order. */
export async function notifyShopPaid(admin: SupabaseClient, orderId: string, tag = 'stripe-webhook') {
  if (!(await claim(admin, orderId, 'paid'))) return;
  const { load: l } = await toBuyer(admin, orderId, 'paid_buyer', tag);
  const { data: admins } = await admin.from('profiles').select(ADMIN_RECIPIENT_COLUMNS).eq('role', 'admin');
  for (const a of admins ?? []) {
    const to = adminChannels(a);
    const m = buildShopEmail('paid_admin', a.language, l.data(a.language), SITE_URL);
    const u = to.email ? (await admin.auth.admin.getUserById(a.id)).data.user : null;
    await Promise.all([
      u?.email ? send([u.email], m.subject, m.text, tag, m.html) : null,
      to.push ? pushToUser(admin, a.id, m.subject, shopNoticeRoute('paid_admin'), tag) : null,
    ]);
  }
}

/** «Ja pots recollir» / «Comanda recollida» to the buyer, once per order. false when not due. */
export async function notifyShopStatus(admin: SupabaseClient, orderId: string, notice: 'ready' | 'picked_up', tag = 'notify-shop') {
  if (!(await claim(admin, orderId, notice))) return false;
  await toBuyer(admin, orderId, notice, tag);
  return true;
}
