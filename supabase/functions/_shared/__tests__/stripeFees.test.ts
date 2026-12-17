import type { Catalogue } from '../licenceCatalogue';
import {
  checkoutForm,
  FEE_KIND,
  feeQuote,
  handleWebhook,
  openFeeYear,
  isPaymentMethodError,
  parseSignatureHeader,
  refundForm,
  returnUrls,
  sameCheckout,
  signPayload,
  startCheckout,
  stripeConfig,
  verifyStripeSignature,
  webhookAction,
  type FeePaymentRecord,
  type FeeQuote,
  type PendingSession,
  type RecordResult,
  type StripeApi,
  type StripeSession,
  type WebhookDeps,
} from '../stripeFees';

const subtle = globalThis.crypto.subtle;
// Obviously fake: real secrets never live in the repo.
const SECRET = 'whsec_fake';
const NOW = 1_800_000_000;
const USER = '00000000-0000-4000-8000-0000000000a1';

const META = { kind: FEE_KIND, user_id: USER, year: '2027' };

const env = (vars: Record<string, string>) => (k: string) => vars[k];

describe('stripeConfig', () => {
  it('is off unless both secrets are set', () => {
    expect(stripeConfig(env({}))).toBeNull();
    expect(stripeConfig(env({ STRIPE_SECRET_KEY: 'x' }))).toBeNull();
    expect(stripeConfig(env({ STRIPE_WEBHOOK_SECRET: 'y' }))).toBeNull();
    expect(stripeConfig(env({ STRIPE_SECRET_KEY: ' ', STRIPE_WEBHOOK_SECRET: 'y' }))).toBeNull();
    expect(stripeConfig(env({ STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'y' }))).toEqual({
      secretKey: 'x',
      webhookSecret: 'y',
      paymentMethods: ['card', 'sepa_debit'],
    });
  });

  it('takes optional payment methods', () => {
    const c = stripeConfig(env({ STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'y', STRIPE_PAYMENT_METHODS: 'card, sepa_debit,card,bad-one' }));
    expect(c?.paymentMethods).toEqual(['card', 'sepa_debit']);
  });
});

/** 2027 as Tresoreria has it: the club quota (membership_fee_years) and the licence prices (licence_prices). */
const CAT_2027: Catalogue = {
  year: 2027,
  clubFeeCents: 3000,
  licences: {
    feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
    fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
  },
};

describe('feeQuote', () => {
  const cat = CAT_2027;

  it('charges the club fee only when the member chose no licence', () => {
    expect(feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: null, code: null }, handlingFeeCents: 0 })).toEqual({
      status: 'payable',
      year: 2027,
      lines: [{ key: 'club', label: 'Quota CAM 9B 2027', cents: cat.clubFeeCents }],
      totalCents: cat.clubFeeCents,
      breakdown: { clubCents: cat.clubFeeCents, licenceCents: 0, handlingCents: 0, federation: null, code: null },
    });
  });

  it('adds the licence and the handling fee as their own lines', () => {
    const q = feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: 'feec', code: 'B' }, handlingFeeCents: 150 });
    expect(q).toEqual({
      status: 'payable',
      year: 2027,
      lines: [
        { key: 'club', label: 'Quota CAM 9B 2027', cents: 3000 },
        { key: 'licence', label: 'Llicència FEEC B 2027', cents: 8090 },
        { key: 'handling', label: 'Despeses de gestió', cents: 150 },
      ],
      totalCents: 3000 + 8090 + 150,
      breakdown: { clubCents: 3000, licenceCents: 8090, handlingCents: 150, federation: 'feec', code: 'B' },
    });
  });

  it('has nothing to pay when paid, without a catalogue or before the form is filled in', () => {
    expect(feeQuote({ year: 2027, catalogue: CAT_2027, paid: true, licence: { federation: null, code: null }, handlingFeeCents: 0 }).status).toBe('paid');
    expect(feeQuote({ year: 1999, catalogue: null, paid: false, licence: { federation: null, code: null }, handlingFeeCents: 0 }).status).toBe('no_catalogue');
    expect(feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: undefined, handlingFeeCents: 0 }).status).toBe('no_form');
  });

  it('is «processing» while a SEPA payment is on its way, unless the fee is already paid', () => {
    const licence = { federation: null, code: null };
    expect(feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, processing: true, licence, handlingFeeCents: 0 })).toEqual({ status: 'processing', year: 2027 });
    expect(feeQuote({ year: 2027, catalogue: CAT_2027, paid: true, processing: true, licence, handlingFeeCents: 0 }).status).toBe('paid');
  });

  it('keeps the FEDME licence (habilitació included) as one federation amount', () => {
    const q = feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: 'fedme', code: 'C' }, handlingFeeCents: 0 });
    expect(q.status === 'payable' && q.breakdown).toEqual({ clubCents: 3000, licenceCents: 15070, handlingCents: 0, federation: 'fedme', code: 'C' });
  });

  it('ignores a negative or broken handling fee', () => {
    const q = feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: null, code: null }, handlingFeeCents: -5 });
    expect(q.status === 'payable' && q.lines.map((l) => l.key)).toEqual(['club']);
  });
});

describe('the year: the newest one Tresoreria has opened (membership_fee_years)', () => {
  it('openFeeYear: the newest year with a fee amount, or null when none is open', () => {
    expect(openFeeYear([{ year: 2026 }, { year: 2028 }, { year: 2027 }])).toBe(2028);
    expect(openFeeYear([])).toBeNull();
    expect(openFeeYear(null)).toBeNull();
  });

  it('nothing to pay while no year is open', () => {
    expect(feeQuote({ year: null, catalogue: null, paid: false, licence: { federation: 'feec', code: 'B' }, handlingFeeCents: 0 })).toEqual({ status: 'not_open', year: null });
  });

  it('charges the year\'s own club quota and licence prices, as set in Tresoreria', () => {
    const cat2028: Catalogue = { year: 2028, clubFeeCents: 3200, licences: { ...CAT_2027.licences, feec: { ...CAT_2027.licences.feec, B: 8500 } } };
    const q = feeQuote({ year: 2028, catalogue: cat2028, paid: false, licence: { federation: 'feec', code: 'B' }, handlingFeeCents: 0 });
    expect(q).toEqual({
      status: 'payable',
      year: 2028,
      lines: [
        { key: 'club', label: 'Quota CAM 9B 2028', cents: 3200 },
        { key: 'licence', label: 'Llicència FEEC B 2028', cents: 8500 },
      ],
      totalCents: 3200 + 8500,
      breakdown: { clubCents: 3200, licenceCents: 8500, handlingCents: 0, federation: 'feec', code: 'B' },
    });
  });

  it('a year without a complete catalogue (no licence prices, e.g. 2026) cannot be paid online', () => {
    expect(feeQuote({ year: 2026, catalogue: null, paid: false, licence: { federation: null, code: null }, handlingFeeCents: 0 }).status).toBe('no_catalogue');
  });
});

describe('returnUrls', () => {
  it('sends the member back to the site they came from when it is ours', () => {
    expect(returnUrls('https://pr-42.cam9b.pages.dev')).toEqual({
      successUrl: 'https://pr-42.cam9b.pages.dev/profile?pagament=ok',
      cancelUrl: 'https://pr-42.cam9b.pages.dev/profile?pagament=cancel',
    });
    expect(returnUrls('http://localhost:8081').successUrl).toBe('http://localhost:8081/profile?pagament=ok');
    expect(returnUrls('https://cam9b.cat', 'https://cam9b.cat/').successUrl).toBe('https://cam9b.cat/profile?pagament=ok');
  });

  it('never redirects to a foreign site', () => {
    expect(returnUrls('https://evil.example').successUrl).toBe('https://cam9b.pages.dev/profile?pagament=ok');
    expect(returnUrls('https://cam9b.pages.dev.evil.example').successUrl).toBe('https://cam9b.pages.dev/profile?pagament=ok');
    expect(returnUrls(null, 'https://cam9b.cat').successUrl).toBe('https://cam9b.cat/profile?pagament=ok');
  });
});

describe('checkoutForm', () => {
  it('builds inline EUR line items and tags the session with the member and year', () => {
    const f = checkoutForm({
      userId: USER,
      email: 'anna@test.cat',
      year: 2027,
      lines: [
        { key: 'club', label: 'Quota CAM 9B 2027', cents: 3000 },
        { key: 'handling', label: 'Despeses de gestió', cents: 100 },
      ],
      successUrl: 'https://cam9b.pages.dev/profile?pagament=ok',
      cancelUrl: 'https://cam9b.pages.dev/profile?pagament=cancel',
      paymentMethods: ['card'],
      breakdown: { clubCents: 3000, licenceCents: 0, handlingCents: 100, federation: null, code: null },
    });
    expect(f.get('mode')).toBe('payment');
    expect(f.get('client_reference_id')).toBe(USER);
    expect(f.get('customer_email')).toBe('anna@test.cat');
    expect(f.get('allowed_payment_method_types[0]')).toBe('card');
    expect(f.get('line_items[0][price_data][currency]')).toBe('eur');
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('3000');
    expect(f.get('line_items[1][price_data][product_data][name]')).toBe('Despeses de gestió');
    expect(f.get('line_items[1][price_data][unit_amount]')).toBe('100');
    expect(f.get('metadata[kind]')).toBe(FEE_KIND);
    expect(f.get('metadata[user_id]')).toBe(USER);
    expect(f.get('metadata[year]')).toBe('2027');
    expect(f.get('payment_intent_data[metadata][user_id]')).toBe(USER);
    // The split is frozen in the session: the webhook never recomputes it (SEPA confirms days later).
    expect(f.get('metadata[club_cents]')).toBe('3000');
    expect(f.get('metadata[licence_cents]')).toBe('0');
    expect(f.get('metadata[handling_cents]')).toBe('100');
    expect(f.get('metadata[licence]')).toBe('');
    expect(f.get('payment_intent_data[metadata][club_cents]')).toBe('3000');
    // Never a Price/Product id: those belong to one Stripe account.
    expect([...f.keys()].some((k) => k.includes('[price]'))).toBe(false);
  });
});

// A Stripe-like event for our session.
function sessionEvent(overrides: Record<string, unknown> = {}, type = 'checkout.session.completed') {
  return {
    id: 'evt_1',
    type,
    created: NOW,
    data: {
      object: {
        id: 'cs_test_1',
        payment_status: 'paid',
        payment_intent: 'pi_1',
        amount_total: 3100,
        metadata: { kind: FEE_KIND, user_id: USER, year: '2027' },
        ...overrides,
      },
    },
  };
}

async function signed(body: string, at = NOW, secret = SECRET) {
  return `t=${at},v1=${await signPayload(body, at, secret, subtle)}`;
}

describe('signatures', () => {
  it('parses the header, with several v1 values', () => {
    expect(parseSignatureHeader('t=12,v1=ab,v0=zz,v1=CD')).toEqual({ timestamp: 12, signatures: ['ab', 'cd'] });
    expect(parseSignatureHeader('v1=ab')).toBeNull();
    expect(parseSignatureHeader('t=12')).toBeNull();
    expect(parseSignatureHeader(null)).toBeNull();
  });

  it('matches a known HMAC-SHA256 value', async () => {
    // printf '%s' '1.{}' | openssl dgst -sha256 -hmac 'whsec_fake'
    expect(await signPayload('{}', 1, SECRET, subtle)).toBe('053faca2a53d12f6795fe7c7ea9c20c662619a44557bf48be5a4104319cfc921');
  });

  it('accepts the right signature and refuses a wrong secret, a changed body or an old one', async () => {
    const body = JSON.stringify(sessionEvent());
    const opts = { nowSeconds: NOW, subtle };
    expect(await verifyStripeSignature(body, await signed(body), SECRET, opts)).toBe(true);
    expect(await verifyStripeSignature(body, `t=${NOW},v1=00,${(await signed(body)).split(',')[1]}`, SECRET, opts)).toBe(true);
    expect(await verifyStripeSignature(body, await signed(body, NOW, 'whsec_other'), SECRET, opts)).toBe(false);
    expect(await verifyStripeSignature(`${body} `, await signed(body), SECRET, opts)).toBe(false);
    expect(await verifyStripeSignature(body, await signed(body, NOW - 301), SECRET, opts)).toBe(false);
    expect(await verifyStripeSignature(body, 'garbage', SECRET, opts)).toBe(false);
  });
});

describe('webhookAction', () => {
  it('records a paid card session as the member\'s fee for that year', () => {
    expect(webhookAction(sessionEvent())).toEqual({
      kind: 'record',
      payment: { userId: USER, year: 2027, sessionId: 'cs_test_1', paymentIntent: 'pi_1', amountCents: 3100, paidOn: '2027-01-15', breakdown: null },
    });
  });

  it('reads the frozen split (club, licence, handling) from the session', () => {
    const a = webhookAction(
      sessionEvent({
        amount_total: 3000 + 8155 + 100,
        metadata: { ...META, club_cents: '3000', licence_cents: '8155', handling_cents: '100', licence: 'fedme:A' },
      }),
    );
    expect(a.kind === 'record' && a.payment.breakdown).toEqual({ clubCents: 3000, licenceCents: 8155, handlingCents: 100, federation: 'fedme', code: 'A' });
  });

  it('drops a split that does not add up to what Stripe charged (stores the total only)', () => {
    const a = webhookAction(sessionEvent({ amount_total: 9999, metadata: { ...META, club_cents: '3000', licence_cents: '0', handling_cents: '0', licence: '' } }));
    expect(a.kind === 'record' && a.payment.breakdown).toBeNull();
    const b = webhookAction(sessionEvent({ amount_total: 3000, metadata: { ...META, club_cents: '3000', licence_cents: 'x', handling_cents: '0', licence: '' } }));
    expect(b.kind === 'record' && b.payment.breakdown).toBeNull();
  });

  it('marks a delayed method (SEPA) as processing, records it when it succeeds, releases it when it fails or expires', () => {
    const session = { userId: USER, year: 2027, sessionId: 'cs_test_1' };
    expect(webhookAction(sessionEvent({ payment_status: 'unpaid' }))).toEqual({ kind: 'processing', session });
    expect(webhookAction(sessionEvent({}, 'checkout.session.async_payment_succeeded')).kind).toBe('record');
    expect(webhookAction(sessionEvent({ payment_status: 'unpaid' }, 'checkout.session.async_payment_failed'))).toEqual({ kind: 'release', session, reason: 'payment failed' });
    expect(webhookAction(sessionEvent({ payment_status: 'unpaid', status: 'expired' }, 'checkout.session.expired'))).toEqual({ kind: 'release', session, reason: 'expired' });
  });

  it('ignores other events, other payments and broken metadata', () => {
    expect(webhookAction({ type: 'charge.refunded' }).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: 'other', user_id: USER, year: '2027' } })).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: FEE_KIND, user_id: 'x', year: '2027' } })).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: FEE_KIND, user_id: USER, year: 'nope' } })).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: 'other' } }, 'checkout.session.expired')).kind).toBe('ignore');
  });

  it('reads an expanded payment intent too', () => {
    const a = webhookAction(sessionEvent({ payment_intent: { id: 'pi_x' } }));
    expect(a.kind === 'record' && a.payment.paymentIntent).toBe('pi_x');
  });
});

describe('handleWebhook', () => {
  const deps = (over: Partial<Pick<WebhookDeps, 'record' | 'session' | 'refund'>> = {}) => ({
    record: jest.fn(async (): Promise<RecordResult> => 'recorded'),
    session: jest.fn(async () => undefined),
    refund: jest.fn(async () => 're_1'),
    ...over,
  });
  const run = async (body: string, signature: string | null, d: ReturnType<typeof deps>, secret: string | null = SECRET) =>
    handleWebhook({ rawBody: body, signature, webhookSecret: secret, nowSeconds: NOW, subtle, ...d });

  it('is 503 while unconfigured', async () => {
    const d = deps();
    const body = JSON.stringify(sessionEvent());
    expect((await run(body, await signed(body), d, null)).status).toBe(503);
    expect(d.record).not.toHaveBeenCalled();
  });

  it('is 400 on a bad or missing signature, and records nothing', async () => {
    const d = deps();
    const body = JSON.stringify(sessionEvent());
    expect((await run(body, await signed(body, NOW, 'whsec_other'), d)).status).toBe(400);
    expect((await run(body, null, d)).status).toBe(400);
    expect(d.record).not.toHaveBeenCalled();
  });

  it('marks the right fee once, and answers 200 to retries', async () => {
    const recorded = new Map<string, FeePaymentRecord>();
    const d = deps({
      record: jest.fn(async (p: FeePaymentRecord): Promise<RecordResult> => {
        if (recorded.has(p.sessionId)) return 'duplicate';
        recorded.set(p.sessionId, p);
        return 'recorded';
      }),
    });
    const body = JSON.stringify(sessionEvent());
    const sig = await signed(body);
    const first = await run(body, sig, d);
    const retry = await run(body, sig, d);
    expect(first).toEqual({ status: 200, body: { received: true, result: 'recorded' } });
    expect(retry).toEqual({ status: 200, body: { received: true, result: 'duplicate' } });
    expect(recorded.size).toBe(1);
    expect(recorded.get('cs_test_1')).toMatchObject({ userId: USER, year: 2027, amountCents: 3100 });
    expect(d.refund).not.toHaveBeenCalled();
  });

  it('refunds by itself a payment for a fee that was already paid, once per session', async () => {
    const log = jest.fn();
    const d = deps({ record: jest.fn(async (): Promise<RecordResult> => 'already_paid') });
    const body = JSON.stringify(sessionEvent());
    const res = await handleWebhook({ rawBody: body, signature: await signed(body), webhookSecret: SECRET, nowSeconds: NOW, subtle, log, ...d });
    expect(res).toEqual({ status: 200, body: { received: true, result: 'already_paid', refund: 're_1' } });
    expect(d.refund).toHaveBeenCalledWith({ paymentIntent: 'pi_1', sessionId: 'cs_test_1', userId: USER, year: 2027 });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('refunded'));
  });

  it('is 500 when the automatic refund fails, so Stripe retries (the refund is idempotent per session)', async () => {
    const d = deps({ record: jest.fn(async (): Promise<RecordResult> => 'already_paid'), refund: jest.fn(() => Promise.reject(new Error('stripe down'))) });
    const body = JSON.stringify(sessionEvent());
    expect((await run(body, await signed(body), d)).status).toBe(500);
  });

  it('does not refund a member who left (logged for a manual look) nor a payment without a payment intent', async () => {
    const left = deps({ record: jest.fn(async (): Promise<RecordResult> => 'not_member') });
    const body = JSON.stringify(sessionEvent());
    expect((await run(body, await signed(body), left)).status).toBe(200);
    expect(left.refund).not.toHaveBeenCalled();
    const noPi = deps({ record: jest.fn(async (): Promise<RecordResult> => 'already_paid') });
    const body2 = JSON.stringify(sessionEvent({ payment_intent: null }));
    expect((await run(body2, await signed(body2), noPi)).status).toBe(200);
    expect(noPi.refund).not.toHaveBeenCalled();
  });

  it('tracks a SEPA payment in flight: processing on completion, released on failure', async () => {
    const d = deps();
    const unpaid = JSON.stringify(sessionEvent({ payment_status: 'unpaid' }));
    expect((await run(unpaid, await signed(unpaid), d)).status).toBe(200);
    expect(d.session).toHaveBeenCalledWith({ userId: USER, year: 2027, sessionId: 'cs_test_1' }, 'processing');
    const failed = JSON.stringify(sessionEvent({ payment_status: 'unpaid' }, 'checkout.session.async_payment_failed'));
    expect((await run(failed, await signed(failed), d)).status).toBe(200);
    expect(d.session).toHaveBeenLastCalledWith({ userId: USER, year: 2027, sessionId: 'cs_test_1' }, 'release');
    expect(d.record).not.toHaveBeenCalled();
  });

  it('is 500 when the session state cannot be saved', async () => {
    const d = deps({ session: jest.fn(() => Promise.reject(new Error('db down'))) });
    const unpaid = JSON.stringify(sessionEvent({ payment_status: 'unpaid' }));
    expect((await run(unpaid, await signed(unpaid), d)).status).toBe(500);
  });

  it('answers 200 to events it ignores, without recording', async () => {
    const d = deps();
    const body = JSON.stringify({ id: 'evt_2', type: 'charge.succeeded', data: { object: {} } });
    const res = await run(body, await signed(body), d);
    expect(res.status).toBe(200);
    expect(d.record).not.toHaveBeenCalled();
    expect(d.session).not.toHaveBeenCalled();
  });

  it('is 500 when recording fails, so Stripe retries', async () => {
    const body = JSON.stringify(sessionEvent());
    const res = await run(body, await signed(body), deps({ record: () => Promise.reject(new Error('db down')) }));
    expect(res.status).toBe(500);
  });
});

describe('refundForm', () => {
  it('refunds the whole payment intent as a duplicate, tagged with the member and year', () => {
    const f = refundForm({ paymentIntent: 'pi_1', sessionId: 'cs_test_1', userId: USER, year: 2027 });
    expect(f.get('payment_intent')).toBe('pi_1');
    expect(f.get('reason')).toBe('duplicate');
    expect(f.get('metadata[kind]')).toBe(FEE_KIND);
    expect(f.get('metadata[session_id]')).toBe('cs_test_1');
    expect(f.get('amount')).toBeNull();
  });
});

describe('isPaymentMethodError', () => {
  it('spots Stripe refusing a payment method that is not enabled', () => {
    expect(isPaymentMethodError(400, { param: 'allowed_payment_method_types', message: 'The payment method type "sepa_debit" is invalid.' })).toBe(true);
    expect(isPaymentMethodError(400, { param: 'allowed_payment_method_types[1]' })).toBe(true);
    expect(isPaymentMethodError(400, { message: 'The payment method type provided: sepa_debit is invalid. Please ensure the provided type is activated in your dashboard' })).toBe(true);
    expect(isPaymentMethodError(400, { param: 'line_items[0]', message: 'Invalid amount' })).toBe(false);
    expect(isPaymentMethodError(401, { message: 'Invalid API key' })).toBe(false);
    expect(isPaymentMethodError(400, undefined)).toBe(false);
  });
});

describe('startCheckout', () => {
  const quote = feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: 'feec', code: 'A' }, handlingFeeCents: 0 });
  const payable = quote.status === 'payable' ? quote : (null as never);
  const sessionFor = (id: string, over: Partial<StripeSession> = {}): StripeSession => ({
    id,
    url: `https://checkout.stripe.com/c/pay/${id}`,
    status: 'open',
    payment_status: 'unpaid',
    amount_total: payable.totalCents,
    metadata: { kind: FEE_KIND, user_id: USER, year: '2027', club_cents: '3000', licence_cents: '6605', handling_cents: '0', licence: 'feec:A' },
    ...over,
  });

  function setup(over: Partial<StripeApi> = {}) {
    const stripe: jest.Mocked<StripeApi> = {
      create: jest.fn(async () => ({ ok: true as const, session: sessionFor('cs_new') })),
      retrieve: jest.fn(async (id: string) => sessionFor(id)),
      expire: jest.fn(async (id: string) => sessionFor(id, { status: 'expired', url: null })),
      ...over,
    } as jest.Mocked<StripeApi>;
    const savePending = jest.fn(async () => undefined);
    const go = (q: FeeQuote, pending: PendingSession | null, methods = ['card', 'sepa_debit']) =>
      startCheckout({
        quote: q,
        pending,
        userId: USER,
        email: 'anna@test.cat',
        successUrl: 'https://cam9b.pages.dev/profile?pagament=ok',
        cancelUrl: 'https://cam9b.pages.dev/profile?pagament=cancel',
        paymentMethods: methods,
        stripe,
        savePending,
      });
    return { stripe, savePending, go };
  }

  it('refuses with 409 when the fee is paid or a SEPA payment is processing', async () => {
    const { stripe, go } = setup();
    expect(await go({ status: 'paid', year: 2027 }, null)).toEqual({ status: 409, body: { error: 'paid' } });
    expect(await go({ status: 'processing', year: 2027 }, { sessionId: 'cs_a', status: 'processing' })).toEqual({ status: 409, body: { error: 'processing' } });
    expect(await go({ status: 'no_form', year: 2027 }, null)).toEqual({ status: 409, body: { error: 'no_form' } });
    expect(await go({ status: 'not_open', year: null }, null)).toEqual({ status: 409, body: { error: 'not_open' } });
    expect(await go(payable, { sessionId: 'cs_a', status: 'processing' })).toEqual({ status: 409, body: { error: 'processing' } });
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it('creates a session (card + SEPA) and remembers it as the open one', async () => {
    const { stripe, savePending, go } = setup();
    expect(await go(payable, null)).toEqual({ status: 200, body: { url: 'https://checkout.stripe.com/c/pay/cs_new' } });
    const form = stripe.create.mock.calls[0][0];
    expect(form.get('allowed_payment_method_types[0]')).toBe('card');
    expect(form.get('allowed_payment_method_types[1]')).toBe('sepa_debit');
    expect(form.get('metadata[licence]')).toBe('feec:A');
    expect(savePending).toHaveBeenCalledWith({ sessionId: 'cs_new', status: 'open' });
  });

  it('reuses the open session when it is still for the same amount', async () => {
    const { stripe, savePending, go } = setup();
    expect(await go(payable, { sessionId: 'cs_old', status: 'open' })).toEqual({ status: 200, body: { url: 'https://checkout.stripe.com/c/pay/cs_old' } });
    expect(stripe.create).not.toHaveBeenCalled();
    expect(stripe.expire).not.toHaveBeenCalled();
    expect(savePending).not.toHaveBeenCalled();
  });

  it('expires the open session before creating a new one when the amount changed', async () => {
    const { stripe, savePending, go } = setup({ retrieve: jest.fn(async (id: string) => sessionFor(id, { amount_total: 1 })) });
    expect((await go(payable, { sessionId: 'cs_old', status: 'open' })).status).toBe(200);
    expect(stripe.expire).toHaveBeenCalledWith('cs_old');
    expect(stripe.expire.mock.invocationCallOrder[0]).toBeLessThan(stripe.create.mock.invocationCallOrder[0]);
    expect(savePending).toHaveBeenCalledWith({ sessionId: 'cs_new', status: 'open' });
  });

  it('starts afresh when the remembered session already expired or is gone', async () => {
    const expired = setup({ retrieve: jest.fn(async (id: string) => sessionFor(id, { status: 'expired', url: null })) });
    expect((await expired.go(payable, { sessionId: 'cs_old', status: 'open' })).status).toBe(200);
    expect(expired.stripe.expire).not.toHaveBeenCalled();
    expect(expired.stripe.create).toHaveBeenCalledTimes(1);
    const gone = setup({ retrieve: jest.fn(async () => null) });
    expect((await gone.go(payable, { sessionId: 'cs_old', status: 'open' })).status).toBe(200);
    expect(gone.stripe.create).toHaveBeenCalledTimes(1);
  });

  it('is 502 without creating anything when the remembered session cannot be read (Stripe error, not 404)', async () => {
    const { stripe, savePending, go } = setup({ retrieve: jest.fn(() => Promise.reject(new Error('stripe 500'))) });
    expect(await go(payable, { sessionId: 'cs_old', status: 'open' })).toEqual({ status: 502, body: { error: 'stripe' } });
    expect(stripe.create).not.toHaveBeenCalled();
    expect(savePending).not.toHaveBeenCalled();
  });

  it('refuses when the remembered session was completed (paid, or SEPA in flight)', async () => {
    const paid = setup({ retrieve: jest.fn(async (id: string) => sessionFor(id, { status: 'complete', payment_status: 'paid' })) });
    expect(await paid.go(payable, { sessionId: 'cs_old', status: 'open' })).toEqual({ status: 409, body: { error: 'paid' } });
    expect(paid.stripe.create).not.toHaveBeenCalled();
    const sepa = setup({ retrieve: jest.fn(async (id: string) => sessionFor(id, { status: 'complete', payment_status: 'unpaid' })) });
    expect(await sepa.go(payable, { sessionId: 'cs_old', status: 'open' })).toEqual({ status: 409, body: { error: 'processing' } });
    expect(sepa.savePending).toHaveBeenCalledWith({ sessionId: 'cs_old', status: 'processing' });
    expect(sepa.stripe.create).not.toHaveBeenCalled();
  });

  it('does not create a second session when the old one cannot be expired (completed meanwhile)', async () => {
    const retrieve = jest
      .fn<Promise<StripeSession | null>, [string]>()
      .mockResolvedValueOnce(sessionFor('cs_old', { amount_total: 1 }))
      .mockResolvedValueOnce(sessionFor('cs_old', { status: 'complete', payment_status: 'paid' }));
    const { stripe, go } = setup({ retrieve, expire: jest.fn(async () => null) });
    expect(await go(payable, { sessionId: 'cs_old', status: 'open' })).toEqual({ status: 409, body: { error: 'paid' } });
    expect(stripe.create).not.toHaveBeenCalled();
  });

  it('retries once with card only when Stripe refuses SEPA (not enabled on the account)', async () => {
    const create = jest
      .fn<ReturnType<StripeApi['create']>, Parameters<StripeApi['create']>>()
      .mockResolvedValueOnce({ ok: false, status: 400, error: { param: 'allowed_payment_method_types', message: 'sepa_debit is not activated' } })
      .mockResolvedValueOnce({ ok: true, session: sessionFor('cs_card') });
    const { savePending, go } = setup({ create });
    expect(await go(payable, null)).toEqual({ status: 200, body: { url: 'https://checkout.stripe.com/c/pay/cs_card' } });
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0].get('allowed_payment_method_types[0]')).toBe('card');
    expect(create.mock.calls[1][0].get('allowed_payment_method_types[1]')).toBeNull();
    expect(savePending).toHaveBeenCalledWith({ sessionId: 'cs_card', status: 'open' });
  });

  it('is 502 when Stripe fails for another reason (no retry), or already card only', async () => {
    const other = setup({ create: jest.fn(async () => ({ ok: false as const, status: 401, error: { message: 'bad key' } })) });
    expect((await other.go(payable, null)).status).toBe(502);
    expect(other.stripe.create).toHaveBeenCalledTimes(1);
    const cardOnly = setup({ create: jest.fn(async () => ({ ok: false as const, status: 400, error: { param: 'allowed_payment_method_types' } })) });
    expect((await cardOnly.go(payable, null, ['card'])).status).toBe(502);
    expect(cardOnly.stripe.create).toHaveBeenCalledTimes(1);
    expect(cardOnly.savePending).not.toHaveBeenCalled();
  });
});

describe('sameCheckout', () => {
  it('matches a session to the quote by amount and split', () => {
    const q = feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: null, code: null }, handlingFeeCents: 0 });
    if (q.status !== 'payable') throw new Error('payable');
    const meta = { kind: FEE_KIND, user_id: USER, year: '2027', club_cents: '3000', licence_cents: '0', handling_cents: '0', licence: '' };
    expect(sameCheckout({ id: 'cs', amount_total: 3000, metadata: meta }, q)).toBe(true);
    expect(sameCheckout({ id: 'cs', amount_total: 3000, metadata: { ...meta, licence: 'feec:A' } }, q)).toBe(false);
    expect(sameCheckout({ id: 'cs', amount_total: 3100, metadata: meta }, q)).toBe(false);
    expect(sameCheckout({ id: 'cs', amount_total: 3000, metadata: { kind: FEE_KIND } }, q)).toBe(false);
  });

  it('an open session no longer matches once Tresoreria changes the price (a new one replaces it)', () => {
    const before = feeQuote({ year: 2027, catalogue: CAT_2027, paid: false, licence: { federation: 'feec', code: 'A' }, handlingFeeCents: 0 });
    const after = feeQuote({ year: 2027, catalogue: { ...CAT_2027, clubFeeCents: 3500 }, paid: false, licence: { federation: 'feec', code: 'A' }, handlingFeeCents: 0 });
    if (before.status !== 'payable' || after.status !== 'payable') throw new Error('payable');
    const meta = { kind: FEE_KIND, user_id: USER, year: '2027', club_cents: '3000', licence_cents: '6605', handling_cents: '0', licence: 'feec:A' };
    expect(sameCheckout({ id: 'cs', amount_total: before.totalCents, metadata: meta }, before)).toBe(true);
    expect(sameCheckout({ id: 'cs', amount_total: before.totalCents, metadata: meta }, after)).toBe(false);
  });
});

describe('Stripe API 2026-09-30 (endive)', () => {
  it('never sends the removed payment_method_types parameter', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'stripeFees.ts'), 'utf8');
    expect(src).not.toMatch(/[`'"]payment_method_types\[/);
  });
});
