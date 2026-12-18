// Online membership fee payments with Stripe Checkout: the pure core of the Edge Functions
// fee-checkout (creates the Checkout Session for the signed-in member) and stripe-webhook
// (verifies Stripe's signature and records the payment). No Deno or npm imports here, so jest
// tests it as is; index.ts files only wire it to Supabase and fetch.
//
// Account-agnostic: nothing here names a Stripe account. The keys live only in the Edge Function
// secrets STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET (docs/STRIPE.md). Without both, the feature
// is off: the functions answer 503 and the profile shows no pay button.
//
// The amount is always computed here, on the server, from the same catalogue the app shows (the
// year's club quota and licence prices, set in Tresoreria: membership_fee_years + licence_prices,
// see licenceCatalogue.ts). The client never sends an amount. The handling fee («Despeses de
// gestió», set in Admin › Botiga) is charged only on Botiga orders (stripeShop.ts): fee-checkout passes
// handlingFeeCents = 0, so the breakdown's handlingCents is 0 (the field stays for older payments).
import { choiceOf, priceOf, type Catalogue, type Federation, type LicenceCode } from './licenceCatalogue.ts';

/** Marks our sessions (metadata.kind) so the webhook ignores any other payment on the account. */
export const FEE_KIND = 'membership_fee';
/** Stripe's default signature tolerance: older events are refused (replays). */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export type StripeConfig = { secretKey: string; webhookSecret: string; paymentMethods: string[] };

/** Card and SEPA Direct Debit unless STRIPE_PAYMENT_METHODS says otherwise. */
export const DEFAULT_PAYMENT_METHODS = ['card', 'sepa_debit'];

/**
 * The Stripe settings from the function's environment, or null while either secret is missing
 * (the feature is then invisible). STRIPE_PAYMENT_METHODS is optional ("card,sepa_debit" by
 * default; e.g. "card" to offer cards only). If the account refuses a method, checkout falls back
 * to card only (startCheckout).
 */
export function stripeConfig(env: (name: string) => string | undefined): StripeConfig | null {
  const secretKey = env('STRIPE_SECRET_KEY')?.trim() ?? '';
  const webhookSecret = env('STRIPE_WEBHOOK_SECRET')?.trim() ?? '';
  if (!secretKey || !webhookSecret) return null;
  const methods = (env('STRIPE_PAYMENT_METHODS') ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => /^[a-z_]+$/.test(m));
  return { secretKey, webhookSecret, paymentMethods: methods.length > 0 ? [...new Set(methods)] : [...DEFAULT_PAYMENT_METHODS] };
}

// ---------------------------------------------------------------------------------------------
// What the member pays
// ---------------------------------------------------------------------------------------------

export type FeeLine = { key: 'club' | 'licence' | 'handling'; label: string; cents: number };

/** The member's licence row for the year: undefined = no row (form not filled in for that year). */
export type LicenceRow = { federation: string | null; code: string | null } | undefined;

/**
 * How a payment splits: only the club quota (and the handling fee) is the club's income; the
 * licence part (FEDME habilitació included) is collected for the federation and paid on to
 * FEEC/FEDME by the club. Frozen in the Checkout Session's metadata and stored with the payment.
 */
export type FeeBreakdown = {
  clubCents: number;
  licenceCents: number;
  handlingCents: number;
  federation: Federation | null;
  code: LicenceCode | null;
};

export type FeeQuote =
  /** Tresoreria has not opened any year (membership_fee_years is empty): nothing to pay. */
  | { status: 'not_open'; year: null }
  | { status: 'paid'; year: number }
  /** A delayed payment (SEPA) was made and Stripe is confirming it: nothing to pay meanwhile. */
  | { status: 'processing'; year: number }
  | { status: 'no_catalogue'; year: number }
  | { status: 'no_form'; year: number }
  | { status: 'payable'; year: number; lines: FeeLine[]; totalCents: number; breakdown: FeeBreakdown };

/**
 * The year members pay: the newest one Tresoreria has opened (a row in membership_fee_years, which
 * «Inicialitzar l'any» / the fee amount creates). null while none is open. Earlier unpaid years are
 * not payable online.
 */
export function openFeeYear(rows: { year: number }[] | null | undefined): number | null {
  const years = (rows ?? []).map((r) => r.year).filter((y) => Number.isInteger(y));
  return years.length > 0 ? Math.max(...years) : null;
}

/**
 * What a member owes for `year` (the open year; null = none open), as Checkout line items: «Quota CAM 9B <year>», the licence's
 * federation part when they chose one, and «Despeses de gestió» when `handlingFeeCents` is > 0
 * (fee-checkout always passes 0 now: the handling fee applies to Botiga orders only).
 * Nothing to pay when the fee is already ticked, a SEPA payment is processing, the year has no
 * catalogue (no club quota or licence prices in Tresoreria), or the member has not chosen for
 * the year yet (no licence row: never assume "club fee only").
 */
export function feeQuote(input: {
  year: number | null;
  licence: LicenceRow;
  paid: boolean;
  /** A completed Checkout with a delayed method (SEPA) is waiting for Stripe's confirmation. */
  processing?: boolean;
  handlingFeeCents: number;
  /** The year's catalogue (catalogueFromRows); null when it has no club quota or licence prices. */
  catalogue: Catalogue | null;
}): FeeQuote {
  const { year } = input;
  if (year === null) return { status: 'not_open', year: null };
  if (input.paid) return { status: 'paid', year };
  if (input.processing) return { status: 'processing', year };
  const { catalogue } = input;
  if (!catalogue || catalogue.year !== year) return { status: 'no_catalogue', year };
  if (!input.licence) return { status: 'no_form', year };
  const choice = choiceOf(input.licence.federation, input.licence.code);
  const price = priceOf(catalogue, choice);
  const lines: FeeLine[] = [{ key: 'club', label: `Quota CAM 9B ${year}`, cents: price.clubCents }];
  if (choice && price.federationCents > 0) {
    lines.push({ key: 'licence', label: `Llicència ${choice.federation.toUpperCase()} ${choice.code} ${year}`, cents: price.federationCents });
  }
  const handling = Number.isInteger(input.handlingFeeCents) && input.handlingFeeCents > 0 ? input.handlingFeeCents : 0;
  if (handling > 0) lines.push({ key: 'handling', label: 'Despeses de gestió', cents: handling });
  const licenced = !!choice && price.federationCents > 0;
  const breakdown: FeeBreakdown = {
    clubCents: price.clubCents,
    licenceCents: licenced ? price.federationCents : 0,
    handlingCents: handling,
    federation: licenced ? choice.federation : null,
    code: licenced ? choice.code : null,
  };
  return { status: 'payable', year, lines, totalCents: lines.reduce((s, l) => s + l.cents, 0), breakdown };
}

/** The breakdown as Stripe metadata (strings): club_cents, licence_cents, handling_cents, licence ("feec:B" or ""). */
export function breakdownMetadata(b: FeeBreakdown): Record<string, string> {
  return {
    club_cents: String(b.clubCents),
    licence_cents: String(b.licenceCents),
    handling_cents: String(b.handlingCents),
    licence: b.federation && b.code ? `${b.federation}:${b.code}` : '',
  };
}

const CENTS = /^\d{1,9}$/;

/** The breakdown back from a session's metadata, or null when missing, broken or not adding up to `totalCents`. */
export function breakdownFromMetadata(meta: Record<string, unknown>, totalCents: number | null): FeeBreakdown | null {
  const nums = [meta.club_cents, meta.licence_cents, meta.handling_cents];
  if (!nums.every((v) => typeof v === 'string' && CENTS.test(v))) return null;
  const [clubCents, licenceCents, handlingCents] = nums.map(Number);
  const licence = typeof meta.licence === 'string' ? meta.licence : '';
  let federation: Federation | null = null;
  let code: LicenceCode | null = null;
  if (licence !== '') {
    const [f, c] = licence.split(':');
    const choice = choiceOf(f, c);
    if (!choice) return null;
    federation = choice.federation;
    code = choice.code;
  }
  if ((licenceCents > 0) !== (federation !== null)) return null;
  if (totalCents === null || clubCents + licenceCents + handlingCents !== totalCents) return null;
  return { clubCents, licenceCents, handlingCents, federation, code };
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
  breakdown: FeeBreakdown;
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
    f.set(`line_items[${i}][quantity]`, '1');
    f.set(`line_items[${i}][price_data][currency]`, 'eur');
    f.set(`line_items[${i}][price_data][unit_amount]`, String(l.cents));
    f.set(`line_items[${i}][price_data][product_data][name]`, l.label);
  });
  const meta = { kind: FEE_KIND, user_id: input.userId, year: String(input.year), ...breakdownMetadata(input.breakdown) };
  for (const [k, v] of Object.entries(meta)) {
    f.set(`metadata[${k}]`, v);
    f.set(`payment_intent_data[metadata][${k}]`, v);
  }
  f.set('payment_intent_data[description]', input.lines[0]?.label ?? `Quota CAM 9B ${input.year}`);
  return f;
}

/** The Checkout Session fields we read (GET/POST /v1/checkout/sessions…). */
export type StripeSession = {
  id: string;
  url?: string | null;
  /** open | complete | expired */
  status?: string | null;
  /** paid | unpaid | no_payment_required */
  payment_status?: string | null;
  amount_total?: number | null;
  metadata?: Record<string, string> | null;
};

export type StripeError = { message?: string; param?: string; code?: string };

/** The three Stripe calls checkout needs; index.ts wires them to fetch. */
export type StripeApi = {
  create(form: URLSearchParams): Promise<{ ok: true; session: StripeSession } | { ok: false; status: number; error?: StripeError }>;
  /** null when Stripe does not know it (404: gone, another account); throws on any other failure. */
  retrieve(sessionId: string): Promise<StripeSession | null>;
  /** POST /v1/checkout/sessions/{id}/expire; null when Stripe refuses (e.g. completed meanwhile). */
  expire(sessionId: string): Promise<StripeSession | null>;
};

/** The member's remembered Checkout Session for the year (table stripe_fee_sessions). */
export type PendingSession = { sessionId: string; status: 'open' | 'processing' };

/** Stripe refusing a payment method that is not enabled on the account (e.g. SEPA not activated). */
export function isPaymentMethodError(status: number, error: StripeError | undefined): boolean {
  if (status !== 400 || !error) return false;
  if (typeof error.param === 'string' && /^(allowed_)?payment_method_types/.test(error.param)) return true;
  return /payment method/i.test(error.message ?? '');
}

/** True when an open session still charges exactly what the quote says (same amount and split). */
export function sameCheckout(session: StripeSession, quote: Extract<FeeQuote, { status: 'payable' }>): boolean {
  if (session.amount_total !== quote.totalCents) return false;
  const meta = session.metadata ?? {};
  return Object.entries(breakdownMetadata(quote.breakdown)).every(([k, v]) => meta[k] === v);
}

export type CheckoutResponse = { status: number; body: Record<string, unknown> };

/**
 * fee-checkout's «checkout» action, minus I/O. Nobody pays twice:
 *  - 409 when the fee is paid, a SEPA payment is processing, or there is nothing to pay;
 *  - at most one open session per member and year: the remembered one is reused while open and
 *    for the same amount, else expired before a new one is created (if it cannot be expired
 *    because it was just completed, no new session);
 *  - if Stripe refuses a payment method (SEPA not enabled), one retry with card only.
 * The webhook refunds by itself whatever still slips through (handleWebhook).
 */
export async function startCheckout(input: {
  quote: FeeQuote;
  pending: PendingSession | null;
  userId: string;
  email: string | null | undefined;
  successUrl: string;
  cancelUrl: string;
  paymentMethods: string[];
  stripe: StripeApi;
  savePending: (p: PendingSession) => Promise<void>;
  log?: (msg: string) => void;
}): Promise<CheckoutResponse> {
  const log = input.log ?? (() => undefined);
  const { quote, stripe } = input;
  if (quote.status !== 'payable') return { status: 409, body: { error: quote.status } };
  if (input.pending?.status === 'processing') return { status: 409, body: { error: 'processing' } };

  // A completed session: paid (the webhook is on its way) or a SEPA payment being confirmed.
  const completed = async (s: StripeSession): Promise<CheckoutResponse> => {
    if (s.payment_status === 'paid') return { status: 409, body: { error: 'paid' } };
    await input.savePending({ sessionId: s.id, status: 'processing' });
    return { status: 409, body: { error: 'processing' } };
  };

  // Reading the remembered session must not fail silently: a Stripe hiccup taken for "gone"
  // would leave two open sessions.
  const read = async (id: string): Promise<StripeSession | null | 'error'> => {
    try {
      return await stripe.retrieve(id);
    } catch (e) {
      log(`could not read ${id}: ${e instanceof Error ? e.message : String(e)}`);
      return 'error';
    }
  };
  const stripeFailed: CheckoutResponse = { status: 502, body: { error: 'stripe' } };

  if (input.pending) {
    const old = await read(input.pending.sessionId);
    if (old === 'error') return stripeFailed;
    if (old?.status === 'complete') return completed(old);
    if (old?.status === 'open') {
      if (old.url && sameCheckout(old, quote)) return { status: 200, body: { url: old.url } };
      const expired = await stripe.expire(old.id);
      if (expired?.status !== 'expired') {
        const now = await read(old.id);
        if (now !== 'error' && now?.status === 'complete') return completed(now);
        if (now === 'error' || now?.status !== 'expired') {
          log(`could not expire ${old.id}`);
          return stripeFailed;
        }
      }
    }
  }

  const form = (methods: string[]) =>
    checkoutForm({
      userId: input.userId,
      email: input.email,
      year: quote.year,
      lines: quote.lines,
      successUrl: input.successUrl,
      cancelUrl: input.cancelUrl,
      paymentMethods: methods,
      breakdown: quote.breakdown,
    });
  let res = await stripe.create(form(input.paymentMethods));
  const cardOnly = input.paymentMethods.length === 1 && input.paymentMethods[0] === 'card';
  if (!res.ok && !cardOnly && isPaymentMethodError(res.status, res.error)) {
    log(`payment methods ${input.paymentMethods.join(',')} refused (${res.error?.message ?? res.status}); retrying with card only`);
    res = await stripe.create(form(['card']));
  }
  if (!res.ok || !res.session.url) {
    log(`create failed: ${res.ok ? 'no url' : `${res.status} ${res.error?.message ?? ''}`}`);
    return { status: 502, body: { error: 'stripe' } };
  }
  await input.savePending({ sessionId: res.session.id, status: 'open' });
  return { status: 200, body: { url: res.session.url } };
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
  /** The split frozen at checkout; null for sessions without it (or not adding up). */
  breakdown: FeeBreakdown | null;
};

export type SessionRef = { userId: string; year: number; sessionId: string };

export type WebhookAction =
  | { kind: 'record'; payment: FeePaymentRecord }
  | { kind: 'processing'; session: SessionRef }
  | { kind: 'release'; session: SessionRef; reason: string }
  | { kind: 'ignore'; reason: string };

export type StripeEvent = { id?: string; type?: string; created?: number; data?: { object?: Record<string, unknown> } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HANDLED = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
];

/**
 * What a (verified) event means for the fees:
 *  - checkout.session.completed with payment_status "paid" (card): record it;
 *  - checkout.session.completed still "unpaid" (SEPA and other delayed methods): processing;
 *  - checkout.session.async_payment_succeeded: record it;
 *  - checkout.session.async_payment_failed / checkout.session.expired: release the session;
 *  - anything else: nothing to do.
 * Only our own sessions (metadata.kind = membership_fee) count.
 */
export function webhookAction(event: StripeEvent): WebhookAction {
  const type = event.type ?? '';
  if (!HANDLED.includes(type)) return { kind: 'ignore', reason: `unhandled ${type}` };
  const s = event.data?.object ?? {};
  const meta = (s.metadata ?? {}) as Record<string, unknown>;
  if (meta.kind !== FEE_KIND) return { kind: 'ignore', reason: 'not a membership fee' };
  const userId = typeof meta.user_id === 'string' ? meta.user_id : '';
  const year = Number(meta.year);
  const sessionId = typeof s.id === 'string' ? s.id : '';
  if (!UUID.test(userId) || !Number.isInteger(year) || year < 2000 || year > 2100 || !sessionId) {
    return { kind: 'ignore', reason: 'bad metadata' };
  }
  const session: SessionRef = { userId, year, sessionId };
  if (type === 'checkout.session.async_payment_failed') return { kind: 'release', session, reason: 'payment failed' };
  if (type === 'checkout.session.expired') return { kind: 'release', session, reason: 'expired' };
  if (s.payment_status !== 'paid') {
    return type === 'checkout.session.completed' && s.payment_status === 'unpaid'
      ? { kind: 'processing', session }
      : { kind: 'ignore', reason: `payment ${String(s.payment_status)}` };
  }
  const pi = s.payment_intent;
  const paymentIntent = typeof pi === 'string' ? pi : pi && typeof pi === 'object' && typeof (pi as { id?: unknown }).id === 'string' ? (pi as { id: string }).id : null;
  const amount = typeof s.amount_total === 'number' ? s.amount_total : null;
  const created = typeof event.created === 'number' ? event.created : Math.floor(Date.now() / 1000);
  return {
    kind: 'record',
    payment: { userId, year, sessionId, paymentIntent, amountCents: amount, paidOn: madridDateOf(created), breakdown: breakdownFromMetadata(meta, amount) },
  };
}

/** What record_stripe_fee() answers. */
export type RecordResult = 'recorded' | 'duplicate' | 'already_paid' | 'not_member';

export type RefundRequest = { paymentIntent: string; sessionId: string; userId: string; year: number };

/** The form body for POST https://api.stripe.com/v1/refunds: the whole payment, as a duplicate. */
export function refundForm(r: RefundRequest): URLSearchParams {
  const f = new URLSearchParams();
  f.set('payment_intent', r.paymentIntent);
  f.set('reason', 'duplicate');
  f.set('metadata[kind]', FEE_KIND);
  f.set('metadata[session_id]', r.sessionId);
  f.set('metadata[user_id]', r.userId);
  f.set('metadata[year]', String(r.year));
  return f;
}

/** Idempotency-Key for the refund of one session: Stripe's retries never refund twice. */
export const refundKey = (sessionId: string) => `fee-refund-${sessionId}`;

export type WebhookResponse = { status: number; body: Record<string, unknown> };

export type WebhookDeps = {
  /** record_stripe_fee() */
  record: (p: FeePaymentRecord) => Promise<RecordResult>;
  /** stripe_fee_session_event(): a SEPA payment in flight ('processing') or over ('release'). */
  session: (s: SessionRef, event: 'processing' | 'release') => Promise<void>;
  /** Refunds the whole payment (idempotent per session); returns the refund id. */
  refund: (r: RefundRequest) => Promise<string>;
};

/**
 * The whole webhook, minus I/O: 503 while unconfigured, 400 on a missing or bad signature or
 * body, 200 for everything handled (including ignored events, retries and already-paid fees, so
 * Stripe stops retrying), 500 when recording or refunding fails (Stripe retries; both are
 * idempotent). A payment for a fee that was already paid is refunded automatically.
 */
export async function handleWebhook(
  input: {
    rawBody: string;
    signature: string | null;
    webhookSecret: string | null | undefined;
    nowSeconds: number;
    subtle: SubtleCrypto;
    log?: (msg: string) => void;
    /**
     * Other payments on the same endpoint (the shop): called with every verified event first;
     * a response ends it there, null leaves the event to the fees.
     */
    other?: (event: StripeEvent) => Promise<WebhookResponse | null>;
  } & WebhookDeps,
): Promise<WebhookResponse> {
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
  if (input.other) {
    const handled = await input.other(event);
    if (handled) return handled;
  }
  const id = event.id ?? '?';
  const action = webhookAction(event);
  if (action.kind === 'ignore') {
    log(`${id} ${event.type ?? '?'}: ignored (${action.reason})`);
    return { status: 200, body: { received: true, ignored: action.reason } };
  }
  if (action.kind === 'processing' || action.kind === 'release') {
    try {
      await input.session(action.session, action.kind);
      log(`${id} session ${action.session.sessionId}: ${action.kind}${action.kind === 'release' ? ` (${action.reason})` : ''}`);
      return { status: 200, body: { received: true, session: action.kind } };
    } catch (e) {
      log(`${id} session ${action.session.sessionId}: ${action.kind} failed: ${e instanceof Error ? e.message : String(e)}`);
      return { status: 500, body: { error: 'session update failed' } };
    }
  }
  const p = action.payment;
  let result: RecordResult;
  try {
    result = await input.record(p);
  } catch (e) {
    log(`${id} session ${p.sessionId}: record failed: ${e instanceof Error ? e.message : String(e)}`);
    return { status: 500, body: { error: 'record failed' } };
  }
  if (result === 'not_member') {
    log(`${id} session ${p.sessionId}: not_member (user ${p.userId}, ${p.year}); check it in Stripe`);
  }
  if (result !== 'already_paid') return { status: 200, body: { received: true, result } };
  // Last line of defence: the fee was already paid (manual tick or another session). Give it back.
  if (!p.paymentIntent) {
    log(`${id} session ${p.sessionId}: already_paid but no payment intent to refund (user ${p.userId}, ${p.year}); refund it in Stripe`);
    return { status: 200, body: { received: true, result } };
  }
  try {
    const refund = await input.refund({ paymentIntent: p.paymentIntent, sessionId: p.sessionId, userId: p.userId, year: p.year });
    log(`${id} session ${p.sessionId}: already_paid, refunded ${p.paymentIntent} (${refund}) (user ${p.userId}, ${p.year})`);
    return { status: 200, body: { received: true, result, refund } };
  } catch (e) {
    log(`${id} session ${p.sessionId}: already_paid, refund failed: ${e instanceof Error ? e.message : String(e)}`);
    return { status: 500, body: { error: 'refund failed' } };
  }
}
