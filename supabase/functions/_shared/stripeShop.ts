// Botiga payments with Stripe Checkout: the pure core of the Edge Function shop-checkout (creates
// the Checkout Session for the signed-in user's cart) and of the shop branch of stripe-webhook (the
// same endpoint as the membership fees: sessions are told apart by metadata.kind). No Deno or npm
// imports here, so jest tests it as is.
//
// The amount comes from the cart priced with the catalogue on the server (priceCart), plus the
// handling fee («Despeses de gestió», payment_settings.handling_fee_cents, set in Admin › Botiga) as its
// own line when it is > 0: the app never sends a price. The order's total includes that fee. One order per checkout (shop_orders), frozen with its lines; the webhook
// marks it paid. Anything that cannot be paid (an unknown, cancelled or other-session order, or an
// amount that is not the order's total) is refunded automatically, like a duplicate fee.
import type { PricedLine } from './shopCatalogue.ts';
import { orderRef } from './shopCatalogue.ts';
import { isPaymentMethodError, madridDateOf, type StripeApi, type StripeSession, type WebhookResponse } from './stripeFees.ts';

/** metadata.kind of shop sessions (the fees use 'membership_fee'). */
export const SHOP_KIND = 'shop_order';

const PROD_SITE = 'https://cam9b.pages.dev';
const ALLOWED_ORIGINS = [/^https:\/\/cam9b\.pages\.dev$/, /^https:\/\/pr-\d+\.cam9b\.pages\.dev$/, /^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where Stripe sends the buyer back: the order's page (/botiga/comanda/<id>?pagament=ok) or the
 * cart (?pagament=cancel), on the site the request came from when it is ours, else production.
 */
export function shopReturnUrls(orderId: string, origin: string | null | undefined, siteUrl?: string | null) {
  const site = (siteUrl ?? '').replace(/\/+$/, '');
  const o = (origin ?? '').replace(/\/+$/, '');
  const base = o && (ALLOWED_ORIGINS.some((r) => r.test(o)) || (site !== '' && o === site)) ? o : site || PROD_SITE;
  return {
    successUrl: `${base}/botiga/comanda/${encodeURIComponent(orderId)}?pagament=ok`,
    cancelUrl: `${base}/botiga/carret?pagament=cancel`,
  };
}

/** "Polar CAM 9B · Home · Gris marí · M" for the Checkout line. */
export function lineName(l: Pick<PricedLine, 'product_name' | 'model' | 'color_name' | 'size'>): string {
  return [l.product_name, l.model, l.color_name, l.size].filter((s) => s !== '').join(' · ');
}

/** The Checkout line of the handling fee. */
export const HANDLING_LINE_NAME = 'Despeses de gestió';

/**
 * The form body for POST /v1/checkout/sessions: inline EUR prices, card (+ SEPA unless refused),
 * and the handling fee as a last line «Despeses de gestió» when it is > 0.
 */
export function shopCheckoutForm(input: {
  orderId: string;
  orderNumber: number;
  userId: string;
  email: string | null | undefined;
  lines: PricedLine[];
  /** The handling fee (cents) included in the order's total; 0 = no line. */
  handlingCents: number;
  successUrl: string;
  cancelUrl: string;
  paymentMethods: string[];
}): URLSearchParams {
  const f = new URLSearchParams();
  f.set('mode', 'payment');
  f.set('client_reference_id', input.userId);
  if (input.email) f.set('customer_email', input.email);
  f.set('success_url', input.successUrl);
  f.set('cancel_url', input.cancelUrl);
  f.set('locale', 'auto');
  f.set('submit_type', 'pay');
  input.paymentMethods.forEach((m, i) => f.set(`allowed_payment_method_types[${i}]`, m));
  input.lines.forEach((l, i) => {
    f.set(`line_items[${i}][quantity]`, String(l.quantity));
    f.set(`line_items[${i}][price_data][currency]`, 'eur');
    f.set(`line_items[${i}][price_data][unit_amount]`, String(l.unit_price_cents));
    f.set(`line_items[${i}][price_data][product_data][name]`, lineName(l));
  });
  if (input.handlingCents > 0) {
    const i = input.lines.length;
    f.set(`line_items[${i}][quantity]`, '1');
    f.set(`line_items[${i}][price_data][currency]`, 'eur');
    f.set(`line_items[${i}][price_data][unit_amount]`, String(input.handlingCents));
    f.set(`line_items[${i}][price_data][product_data][name]`, HANDLING_LINE_NAME);
  }
  const meta = { kind: SHOP_KIND, order_id: input.orderId, user_id: input.userId };
  for (const [k, v] of Object.entries(meta)) {
    f.set(`metadata[${k}]`, v);
    f.set(`payment_intent_data[metadata][${k}]`, v);
  }
  f.set('payment_intent_data[description]', `Botiga CAM 9B · Comanda ${orderRef(input.orderNumber)}`);
  return f;
}

/** A pending order of the user's that still has a Checkout Session (shop_orders, status pending). */
export type PendingOrder = { orderId: string; sessionId: string };

export type ShopCheckoutResponse = { status: number; body: Record<string, unknown> };

/**
 * shop-checkout, minus I/O. The cart is already priced (`lines`); `handlingCents` (the fee read
 * once by the caller) goes both into the order's total and into the Checkout line, so the payment
 * always matches the order. Nobody pays the
 * same cart twice by accident: the user's earlier open sessions are expired first (and their
 * orders cancelled); if one turns out completed, no new session (409 `paid` / `processing`).
 * Then a new order, a new session (one retry with card only if a method is refused), and the
 * session id saved with the order. A failed session cancels the new order.
 */
export async function startShopCheckout(input: {
  lines: PricedLine[];
  /** The handling fee (cents, 0 = none). */
  handlingCents: number;
  pending: PendingOrder[];
  userId: string;
  email: string | null | undefined;
  origin: string | null | undefined;
  siteUrl: string | null | undefined;
  paymentMethods: string[];
  stripe: StripeApi;
  /** shop_open_order(): the order with its lines and handling fee (total = lines + fee). */
  openOrder: (lines: PricedLine[], handlingCents: number) => Promise<{ id: string; number: number }>;
  /** shop_session_event(): 'attach' the new session, 'release' (cancel) an order. */
  sessionEvent: (orderId: string, sessionId: string | null, event: 'attach' | 'release') => Promise<void>;
  log?: (msg: string) => void;
}): Promise<ShopCheckoutResponse> {
  const log = input.log ?? (() => undefined);
  const { stripe } = input;
  if (input.lines.length === 0) return { status: 409, body: { error: 'empty' } };
  const stripeFailed: ShopCheckoutResponse = { status: 502, body: { error: 'stripe' } };

  const read = async (id: string): Promise<StripeSession | null | 'error'> => {
    try {
      return await stripe.retrieve(id);
    } catch (e) {
      log(`could not read ${id}: ${e instanceof Error ? e.message : String(e)}`);
      return 'error';
    }
  };
  const completed = (s: StripeSession): ShopCheckoutResponse => ({ status: 409, body: { error: s.payment_status === 'paid' ? 'paid' : 'processing' } });

  for (const p of input.pending) {
    let s = await read(p.sessionId);
    if (s === 'error') return stripeFailed;
    if (s?.status === 'complete') return completed(s);
    if (s?.status === 'open') {
      const expired = await stripe.expire(s.id);
      if (expired?.status !== 'expired') {
        s = await read(p.sessionId);
        if (s !== 'error' && s?.status === 'complete') return completed(s);
        if (s === 'error' || s?.status !== 'expired') {
          log(`could not expire ${p.sessionId}`);
          return stripeFailed;
        }
      }
    }
    await input.sessionEvent(p.orderId, p.sessionId, 'release');
  }

  const handlingCents = Number.isInteger(input.handlingCents) && input.handlingCents > 0 ? input.handlingCents : 0;
  const order = await input.openOrder(input.lines, handlingCents);
  const { successUrl, cancelUrl } = shopReturnUrls(order.id, input.origin, input.siteUrl);
  const form = (methods: string[]) =>
    shopCheckoutForm({ orderId: order.id, orderNumber: order.number, userId: input.userId, email: input.email, lines: input.lines, handlingCents, successUrl, cancelUrl, paymentMethods: methods });
  let res = await stripe.create(form(input.paymentMethods));
  const cardOnly = input.paymentMethods.length === 1 && input.paymentMethods[0] === 'card';
  if (!res.ok && !cardOnly && isPaymentMethodError(res.status, res.error)) {
    log(`payment methods ${input.paymentMethods.join(',')} refused (${res.error?.message ?? res.status}); retrying with card only`);
    res = await stripe.create(form(['card']));
  }
  if (!res.ok || !res.session.url) {
    log(`create failed: ${res.ok ? 'no url' : `${res.status} ${res.error?.message ?? ''}`}`);
    await input.sessionEvent(order.id, null, 'release');
    return stripeFailed;
  }
  await input.sessionEvent(order.id, res.session.id, 'attach');
  return { status: 200, body: { url: res.session.url, orderId: order.id } };
}

// ---------------------------------------------------------------------------------------------
// Webhook (shop branch)
// ---------------------------------------------------------------------------------------------

export type ShopPayment = { orderId: string; sessionId: string; paymentIntent: string | null; amountCents: number | null; paidAt: string };
export type ShopSessionRef = { orderId: string; sessionId: string };

export type ShopWebhookAction =
  | { kind: 'record'; payment: ShopPayment }
  | { kind: 'processing'; session: ShopSessionRef }
  | { kind: 'release'; session: ShopSessionRef; reason: string }
  | { kind: 'ignore'; reason: string };

type StripeEvent = { id?: string; type?: string; created?: number; data?: { object?: Record<string, unknown> } };

const HANDLED = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
];

/** True for events about a shop session (metadata.kind = shop_order). */
export function isShopEvent(event: StripeEvent): boolean {
  const meta = (event.data?.object?.metadata ?? {}) as Record<string, unknown>;
  return meta.kind === SHOP_KIND;
}

/** What a verified shop event means (same rules as the fees: paid → record, unpaid → processing…). */
export function shopWebhookAction(event: StripeEvent): ShopWebhookAction {
  const type = event.type ?? '';
  if (!HANDLED.includes(type)) return { kind: 'ignore', reason: `unhandled ${type}` };
  const s = event.data?.object ?? {};
  const meta = (s.metadata ?? {}) as Record<string, unknown>;
  if (meta.kind !== SHOP_KIND) return { kind: 'ignore', reason: 'not a shop order' };
  const orderId = typeof meta.order_id === 'string' ? meta.order_id : '';
  const sessionId = typeof s.id === 'string' ? s.id : '';
  if (!UUID.test(orderId) || !sessionId) return { kind: 'ignore', reason: 'bad metadata' };
  const session = { orderId, sessionId };
  if (type === 'checkout.session.async_payment_failed') return { kind: 'release', session, reason: 'payment failed' };
  if (type === 'checkout.session.expired') return { kind: 'release', session, reason: 'expired' };
  if (s.payment_status !== 'paid') {
    return type === 'checkout.session.completed' && s.payment_status === 'unpaid'
      ? { kind: 'processing', session }
      : { kind: 'ignore', reason: `payment ${String(s.payment_status)}` };
  }
  const pi = s.payment_intent;
  const paymentIntent =
    typeof pi === 'string' ? pi : pi && typeof pi === 'object' && typeof (pi as { id?: unknown }).id === 'string' ? (pi as { id: string }).id : null;
  const created = typeof event.created === 'number' ? event.created : Math.floor(Date.now() / 1000);
  return {
    kind: 'record',
    payment: {
      orderId,
      sessionId,
      paymentIntent,
      amountCents: typeof s.amount_total === 'number' ? s.amount_total : null,
      paidAt: new Date(created * 1000).toISOString(),
    },
  };
}

/** What record_shop_payment() answers. */
export type ShopRecordResult = 'recorded' | 'duplicate' | 'refund';

export type ShopRefundRequest = { paymentIntent: string; sessionId: string; orderId: string };

/** POST /v1/refunds body: the whole payment. */
export function shopRefundForm(r: ShopRefundRequest): URLSearchParams {
  const f = new URLSearchParams();
  f.set('payment_intent', r.paymentIntent);
  f.set('reason', 'requested_by_customer');
  f.set('metadata[kind]', SHOP_KIND);
  f.set('metadata[session_id]', r.sessionId);
  f.set('metadata[order_id]', r.orderId);
  return f;
}

/** Idempotency-Key of a shop session's refund: retries never refund twice. */
export const shopRefundKey = (sessionId: string) => `shop-refund-${sessionId}`;

export type ShopWebhookDeps = {
  /** record_shop_payment() */
  record: (p: ShopPayment) => Promise<ShopRecordResult>;
  /** shop_session_event(): processing / release. */
  session: (s: ShopSessionRef, event: 'processing' | 'release') => Promise<void>;
  refund: (r: ShopRefundRequest) => Promise<string>;
  /** Emails «Comanda rebuda» / «Nova comanda» once (claims the order's paid notice). Never throws to Stripe. */
  notifyPaid: (orderId: string) => Promise<void>;
};

/**
 * The shop branch of the webhook (after the signature check and parsing): 200 for everything
 * handled, 500 when recording, the session update or a refund fails (Stripe retries; all are
 * idempotent). Emails go after the payment is recorded; their failure is only logged.
 */
export async function handleShopEvent(event: StripeEvent, deps: ShopWebhookDeps, log: (msg: string) => void = () => undefined): Promise<WebhookResponse> {
  const id = event.id ?? '?';
  const action = shopWebhookAction(event);
  if (action.kind === 'ignore') {
    log(`${id} ${event.type ?? '?'}: ignored (${action.reason})`);
    return { status: 200, body: { received: true, ignored: action.reason } };
  }
  if (action.kind === 'processing' || action.kind === 'release') {
    try {
      await deps.session(action.session, action.kind);
      log(`${id} shop order ${action.session.orderId}: ${action.kind}`);
      return { status: 200, body: { received: true, session: action.kind } };
    } catch (e) {
      log(`${id} shop order ${action.session.orderId}: ${action.kind} failed: ${e instanceof Error ? e.message : String(e)}`);
      return { status: 500, body: { error: 'session update failed' } };
    }
  }
  const p = action.payment;
  let result: ShopRecordResult;
  try {
    result = await deps.record(p);
  } catch (e) {
    log(`${id} shop order ${p.orderId}: record failed: ${e instanceof Error ? e.message : String(e)}`);
    return { status: 500, body: { error: 'record failed' } };
  }
  if (result === 'recorded' || result === 'duplicate') {
    // A retry after a failed email may send it now: the notice is claimed once per order.
    try {
      await deps.notifyPaid(p.orderId);
    } catch (e) {
      log(`${id} shop order ${p.orderId}: notice failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    return { status: 200, body: { received: true, result } };
  }
  if (!p.paymentIntent) {
    log(`${id} shop order ${p.orderId}: cannot be paid and no payment intent to refund; refund it by hand`);
    return { status: 200, body: { received: true, result } };
  }
  try {
    const refund = await deps.refund({ paymentIntent: p.paymentIntent, sessionId: p.sessionId, orderId: p.orderId });
    log(`${id} shop order ${p.orderId}: cannot be paid, refunded ${p.paymentIntent} (${refund})`);
    return { status: 200, body: { received: true, result, refund } };
  } catch (e) {
    log(`${id} shop order ${p.orderId}: refund failed: ${e instanceof Error ? e.message : String(e)}`);
    return { status: 500, body: { error: 'refund failed' } };
  }
}

/** Madrid day of an ISO time (for emails and the treasury). */
export const madridDay = (iso: string) => madridDateOf(Math.floor(Date.parse(iso) / 1000));
