// Online membership fee payments with Stripe Checkout: the pure core of the Edge Functions
// fee-checkout (creates the Checkout Session for the signed-in member) and stripe-webhook
// (verifies Stripe's signature and records the payment). No Deno or npm imports here, so jest
// tests it as is; index.ts files only wire it to Supabase and fetch.
//
// Account-agnostic: nothing here names a Stripe account. The keys live only in the Edge Function
// secrets STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (docs/STRIPE.md). Without both, the feature
// is off: the functions answer 503 and the profile shows no pay button.
//
// The amount is always computed here, on the server, from the same catalogue the app shows
// (licenceCatalogue.ts: club fee + the federation part of the licence chosen for the year) plus
// the handling fee admins set in Tresoreria. The client never sends an amount.
import { catalogueFor, choiceOf, priceOf, type Catalogue } from './licenceCatalogue.ts';

/** Marks our sessions (metadata.kind) so the webhook ignores any other payment on the account. */
export const FEE_KIND = 'membership_fee';
/** Stripe's default signature tolerance: older events are refused (replays). */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export type StripeConfig = { secretKey: string; webhookSecret: string; paymentMethods: string[] };

/**
 * The Stripe settings from the function's environment, or null while either secret is missing
 * (the feature is then invisible). STRIPE_PAYMENT_METHODS is optional ("card" by default; e.g.
 * "card,sepa_debit" once SEPA is enabled in the Stripe dashboard).
 */
export function stripeConfig(env: (name: string) => string | undefined): StripeConfig | null {
  const secretKey = env('STRIPE_SECRET_KEY')?.trim() ?? '';
  const webhookSecret = env('STRIPE_WEBHOOK_SECRET')?.trim() ?? '';
  if (!secretKey || !webhookSecret) return null;
  const methods = (env('STRIPE_PAYMENT_METHODS') ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => /^[a-z_]+$/.test(m));
  return { secretKey, webhookSecret, paymentMethods: methods.length > 0 ? [...new Set(methods)] : ['card'] };
}

// ---------------------------------------------------------------------------------------------
// What the member pays
// ---------------------------------------------------------------------------------------------

export type FeeLine = { key: 'club' | 'licence' | 'handling'; label: string; cents: number };

/** The member's licence row for the year: undefined = no row (form not filled in for that year). */
export type LicenceRow = { federation: string | null; code: string | null } | undefined;

export type FeeQuote =
  | { status: 'paid'; year: number }
  | { status: 'no_catalogue'; year: number }
  | { status: 'no_form'; year: number }
  | { status: 'payable'; year: number; lines: FeeLine[]; totalCents: number };

/**
 * What a member owes for `year`, as Checkout line items: «Quota CAM 9B <year>», the licence's
 * federation part when they chose one, and «Despeses de gestió» when the handling fee is > 0.
 * Nothing to pay when the fee is already ticked, the year has no catalogue, or the member has not
 * chosen for the year yet (no licence row: never assume "club fee only").
 */
export function feeQuote(input: {
  year: number;
  licence: LicenceRow;
  paid: boolean;
  handlingFeeCents: number;
  catalogue?: Catalogue | null;
}): FeeQuote {
  const { year } = input;
  if (input.paid) return { status: 'paid', year };
  const catalogue = input.catalogue === undefined ? catalogueFor(year) : input.catalogue;
  if (!catalogue) return { status: 'no_catalogue', year };
  if (!input.licence) return { status: 'no_form', year };
  const choice = choiceOf(input.licence.federation, input.licence.code);
  const price = priceOf(catalogue, choice);
  const lines: FeeLine[] = [{ key: 'club', label: `Quota CAM 9B ${year}`, cents: price.clubCents }];
  if (choice && price.federationCents > 0) {
    lines.push({ key: 'licence', label: `Llicència ${choice.federation.toUpperCase()} ${choice.code} ${year}`, cents: price.federationCents });
  }
  const handling = Number.isInteger(input.handlingFeeCents) && input.handlingFeeCents > 0 ? input.handlingFeeCents : 0;
  if (handling > 0) lines.push({ key: 'handling', label: 'Despeses de gestió', cents: handling });
  return { status: 'payable', year, lines, totalCents: lines.reduce((s, l) => s + l.cents, 0) };
}

// ---------------------------------------------------------------------------------------------
// Checkout Session
// ---------------------------------------------------------------------------------------------

const PROD_SITE = 'https://cam9b.pages.dev';
const ALLOWED_ORIGINS = [/^https:\/\/cam9b\.pages\.dev$/, /^https:\/\/pr-\d+\.cam9b\.pages\.dev$/, /^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/];

/**
 * Where Stripe sends the member back: the profile with ?pagament=ok|cancel, on the site the
 * request came from when it is ours (production, a PR preview, local dev, or SITE_URL), else on
 * production. Never a URL chosen by the client.
 */
export function returnUrls(origin: string | null | undefined, siteUrl?: string | null): { successUrl: string; cancelUrl: string } {
  const site = (siteUrl ?? '').replace(/\/+$/, '');
  const o = (origin ?? '').replace(/\/+$/, '');
  const base = o && (ALLOWED_ORIGINS.some((r) => r.test(o)) || (site !== '' && o === site)) ? o : site || PROD_SITE;
  return { successUrl: `${base}/profile?pagament=ok`, cancelUrl: `${base}/profile?pagament=cancel` };
}

/** The form body for POST https://api.stripe.com/v1/checkout/sessions (inline prices in EUR). */
export function checkoutForm(input: {
  userId: string;
  email: string | null | undefined;
  year: number;
  lines: FeeLine[];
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
  input.paymentMethods.forEach((m, i) => f.set(`payment_method_types[${i}]`, m));
  input.lines.forEach((l, i) => {
    f.set(`line_items[${i}][quantity]`, '1');
    f.set(`line_items[${i}][price_data][currency]`, 'eur');
    f.set(`line_items[${i}][price_data][unit_amount]`, String(l.cents));
    f.set(`line_items[${i}][price_data][product_data][name]`, l.label);
  });
  const meta = { kind: FEE_KIND, user_id: input.userId, year: String(input.year) };
  for (const [k, v] of Object.entries(meta)) {
    f.set(`metadata[${k}]`, v);
    f.set(`payment_intent_data[metadata][${k}]`, v);
  }
  f.set('payment_intent_data[description]', input.lines[0]?.label ?? `Quota CAM 9B ${input.year}`);
  return f;
}

// ---------------------------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------------------------

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Constant-time comparison of two hex strings. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The Stripe-Signature header: "t=<unix seconds>,v1=<hex>[,v1=<hex>...]". */
export function parseSignatureHeader(header: string | null | undefined): { timestamp: number; signatures: string[] } | null {
  if (!header) return null;
  let timestamp = NaN;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't') timestamp = Number(v);
    else if (k === 'v1' && /^[0-9a-f]+$/i.test(v)) signatures.push(v.toLowerCase());
  }
  return Number.isFinite(timestamp) && signatures.length > 0 ? { timestamp, signatures } : null;
}

/** HMAC-SHA256 of "<t>.<raw body>" with the endpoint's signing secret, as Stripe signs events. */
export async function signPayload(payload: string, timestamp: number, secret: string, subtle: SubtleCrypto): Promise<string> {
  const key = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await subtle.sign('HMAC', key, enc.encode(`${timestamp}.${payload}`)));
}

/** True when one of the header's v1 signatures matches the raw body and it is recent enough. */
export async function verifyStripeSignature(
  payload: string,
  header: string | null | undefined,
  secret: string,
  opts: { nowSeconds: number; subtle: SubtleCrypto; toleranceSeconds?: number },
): Promise<boolean> {
  const parsed = parseSignatureHeader(header);
  if (!parsed || !secret) return false;
  const tolerance = opts.toleranceSeconds ?? SIGNATURE_TOLERANCE_SECONDS;
  if (Math.abs(opts.nowSeconds - parsed.timestamp) > tolerance) return false;
  const expected = await signPayload(payload, parsed.timestamp, secret, opts.subtle);
  return parsed.signatures.some((s) => safeEqual(s, expected));
}

/** Madrid calendar date (YYYY-MM-DD) of a unix timestamp in seconds. */
export function madridDateOf(unixSeconds: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(unixSeconds * 1000),
  );
}

export type FeePaymentRecord = {
  userId: string;
  year: number;
  sessionId: string;
  paymentIntent: string | null;
  amountCents: number | null;
  paidOn: string;
};

export type WebhookAction = { kind: 'record'; payment: FeePaymentRecord } | { kind: 'ignore'; reason: string };

type StripeEvent = { id?: string; type?: string; created?: number; data?: { object?: Record<string, unknown> } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What a (verified) event means for the fees:
 *  - checkout.session.completed with payment_status "paid" (card): record it;
 *  - checkout.session.completed still "unpaid" (SEPA and other delayed methods): wait;
 *  - checkout.session.async_payment_succeeded: record it;
 *  - checkout.session.async_payment_failed and anything else: nothing to do.
 * Only our own sessions (metadata.kind = membership_fee) count.
 */
export function webhookAction(event: StripeEvent): WebhookAction {
  const type = event.type ?? '';
  if (type !== 'checkout.session.completed' && type !== 'checkout.session.async_payment_succeeded') {
    return { kind: 'ignore', reason: type === 'checkout.session.async_payment_failed' ? 'payment failed' : `unhandled ${type}` };
  }
  const s = event.data?.object ?? {};
  const meta = (s.metadata ?? {}) as Record<string, unknown>;
  if (meta.kind !== FEE_KIND) return { kind: 'ignore', reason: 'not a membership fee' };
  if (s.payment_status !== 'paid') return { kind: 'ignore', reason: `payment ${String(s.payment_status)}` };
  const userId = typeof meta.user_id === 'string' ? meta.user_id : '';
  const year = Number(meta.year);
  const sessionId = typeof s.id === 'string' ? s.id : '';
  if (!UUID.test(userId) || !Number.isInteger(year) || year < 2000 || year > 2100 || !sessionId) {
    return { kind: 'ignore', reason: 'bad metadata' };
  }
  const pi = s.payment_intent;
  const paymentIntent = typeof pi === 'string' ? pi : pi && typeof pi === 'object' && typeof (pi as { id?: unknown }).id === 'string' ? (pi as { id: string }).id : null;
  const amount = typeof s.amount_total === 'number' ? s.amount_total : null;
  const created = typeof event.created === 'number' ? event.created : Math.floor(Date.now() / 1000);
  return { kind: 'record', payment: { userId, year, sessionId, paymentIntent, amountCents: amount, paidOn: madridDateOf(created) } };
}

/** What record_stripe_fee() answers. */
export type RecordResult = 'recorded' | 'duplicate' | 'already_paid' | 'not_member';

export type WebhookResponse = { status: number; body: Record<string, unknown> };

/**
 * The whole webhook, minus I/O: 503 while unconfigured, 400 on a missing or bad signature or
 * body, 200 for everything handled (including ignored events, retries and already-paid fees, so
 * Stripe stops retrying), 500 when recording fails (Stripe retries; the record is idempotent).
 */
export async function handleWebhook(input: {
  rawBody: string;
  signature: string | null;
  webhookSecret: string | null | undefined;
  nowSeconds: number;
  subtle: SubtleCrypto;
  record: (p: FeePaymentRecord) => Promise<RecordResult>;
  log?: (msg: string) => void;
}): Promise<WebhookResponse> {
  const log = input.log ?? (() => undefined);
  if (!input.webhookSecret) return { status: 503, body: { error: 'not configured' } };
  const ok = await verifyStripeSignature(input.rawBody, input.signature, input.webhookSecret, {
    nowSeconds: input.nowSeconds,
    subtle: input.subtle,
  });
  if (!ok) return { status: 400, body: { error: 'bad signature' } };
  let event: StripeEvent;
  try {
    event = JSON.parse(input.rawBody) as StripeEvent;
  } catch {
    return { status: 400, body: { error: 'bad body' } };
  }
  const action = webhookAction(event);
  if (action.kind === 'ignore') {
    log(`${event.id ?? '?'} ${event.type ?? '?'}: ignored (${action.reason})`);
    return { status: 200, body: { received: true, ignored: action.reason } };
  }
  try {
    const result = await input.record(action.payment);
    if (result === 'already_paid' || result === 'not_member') {
      log(`${event.id ?? '?'} session ${action.payment.sessionId}: ${result} (user ${action.payment.userId}, ${action.payment.year}); check it in Stripe`);
    }
    return { status: 200, body: { received: true, result } };
  } catch (e) {
    log(`${event.id ?? '?'} session ${action.payment.sessionId}: record failed: ${e instanceof Error ? e.message : String(e)}`);
    return { status: 500, body: { error: 'record failed' } };
  }
}
