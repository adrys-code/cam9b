import { CATALOGUES } from '../licenceCatalogue';
import {
  checkoutForm,
  FEE_KIND,
  feeQuote,
  handleWebhook,
  parseSignatureHeader,
  returnUrls,
  signPayload,
  stripeConfig,
  verifyStripeSignature,
  webhookAction,
  type FeePaymentRecord,
  type RecordResult,
} from '../stripeFees';

const subtle = globalThis.crypto.subtle;
// Obviously fake: real secrets never live in the repo.
const SECRET = 'whsec_fake';
const NOW = 1_800_000_000;
const USER = '00000000-0000-4000-8000-0000000000a1';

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
      paymentMethods: ['card'],
    });
  });

  it('takes optional payment methods', () => {
    const c = stripeConfig(env({ STRIPE_SECRET_KEY: 'x', STRIPE_WEBHOOK_SECRET: 'y', STRIPE_PAYMENT_METHODS: 'card, sepa_debit,card,bad-one' }));
    expect(c?.paymentMethods).toEqual(['card', 'sepa_debit']);
  });
});

describe('feeQuote', () => {
  const cat = CATALOGUES[2027];

  it('charges the club fee only when the member chose no licence', () => {
    expect(feeQuote({ year: 2027, paid: false, licence: { federation: null, code: null }, handlingFeeCents: 0 })).toEqual({
      status: 'payable',
      year: 2027,
      lines: [{ key: 'club', label: 'Quota CAM 9B 2027', cents: cat.clubFeeCents }],
      totalCents: cat.clubFeeCents,
    });
  });

  it('adds the licence and the handling fee as their own lines', () => {
    const q = feeQuote({ year: 2027, paid: false, licence: { federation: 'feec', code: 'B' }, handlingFeeCents: 150 });
    expect(q).toEqual({
      status: 'payable',
      year: 2027,
      lines: [
        { key: 'club', label: 'Quota CAM 9B 2027', cents: 3000 },
        { key: 'licence', label: 'Llicència FEEC B 2027', cents: 8090 },
        { key: 'handling', label: 'Despeses de gestió', cents: 150 },
      ],
      totalCents: 3000 + 8090 + 150,
    });
  });

  it('has nothing to pay when paid, without a catalogue or before the form is filled in', () => {
    expect(feeQuote({ year: 2027, paid: true, licence: { federation: null, code: null }, handlingFeeCents: 0 }).status).toBe('paid');
    expect(feeQuote({ year: 1999, paid: false, licence: { federation: null, code: null }, handlingFeeCents: 0 }).status).toBe('no_catalogue');
    expect(feeQuote({ year: 2027, paid: false, licence: undefined, handlingFeeCents: 0 }).status).toBe('no_form');
  });

  it('ignores a negative or broken handling fee', () => {
    const q = feeQuote({ year: 2027, paid: false, licence: { federation: null, code: null }, handlingFeeCents: -5 });
    expect(q.status === 'payable' && q.lines.map((l) => l.key)).toEqual(['club']);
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
    });
    expect(f.get('mode')).toBe('payment');
    expect(f.get('client_reference_id')).toBe(USER);
    expect(f.get('customer_email')).toBe('anna@test.cat');
    expect(f.get('payment_method_types[0]')).toBe('card');
    expect(f.get('line_items[0][price_data][currency]')).toBe('eur');
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('3000');
    expect(f.get('line_items[1][price_data][product_data][name]')).toBe('Despeses de gestió');
    expect(f.get('line_items[1][price_data][unit_amount]')).toBe('100');
    expect(f.get('metadata[kind]')).toBe(FEE_KIND);
    expect(f.get('metadata[user_id]')).toBe(USER);
    expect(f.get('metadata[year]')).toBe('2027');
    expect(f.get('payment_intent_data[metadata][user_id]')).toBe(USER);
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
      payment: { userId: USER, year: 2027, sessionId: 'cs_test_1', paymentIntent: 'pi_1', amountCents: 3100, paidOn: '2027-01-15' },
    });
  });

  it('waits for delayed methods (SEPA) and records them when they succeed', () => {
    expect(webhookAction(sessionEvent({ payment_status: 'unpaid' })).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({}, 'checkout.session.async_payment_succeeded')).kind).toBe('record');
    expect(webhookAction(sessionEvent({ payment_status: 'unpaid' }, 'checkout.session.async_payment_failed'))).toEqual({
      kind: 'ignore',
      reason: 'payment failed',
    });
  });

  it('ignores other events, other payments and broken metadata', () => {
    expect(webhookAction({ type: 'charge.refunded' }).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: 'other', user_id: USER, year: '2027' } })).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: FEE_KIND, user_id: 'x', year: '2027' } })).kind).toBe('ignore');
    expect(webhookAction(sessionEvent({ metadata: { kind: FEE_KIND, user_id: USER, year: 'nope' } })).kind).toBe('ignore');
  });

  it('reads an expanded payment intent too', () => {
    const a = webhookAction(sessionEvent({ payment_intent: { id: 'pi_x' } }));
    expect(a.kind === 'record' && a.payment.paymentIntent).toBe('pi_x');
  });
});

describe('handleWebhook', () => {
  const run = async (body: string, signature: string | null, record: (p: FeePaymentRecord) => Promise<RecordResult>, secret: string | null = SECRET) =>
    handleWebhook({ rawBody: body, signature, webhookSecret: secret, nowSeconds: NOW, subtle, record });

  it('is 503 while unconfigured', async () => {
    const record = jest.fn();
    const body = JSON.stringify(sessionEvent());
    expect((await run(body, await signed(body), record, null)).status).toBe(503);
    expect(record).not.toHaveBeenCalled();
  });

  it('is 400 on a bad or missing signature, and records nothing', async () => {
    const record = jest.fn();
    const body = JSON.stringify(sessionEvent());
    expect((await run(body, await signed(body, NOW, 'whsec_other'), record)).status).toBe(400);
    expect((await run(body, null, record)).status).toBe(400);
    expect(record).not.toHaveBeenCalled();
  });

  it('marks the right fee once, and answers 200 to retries', async () => {
    const recorded = new Map<string, FeePaymentRecord>();
    const record = jest.fn(async (p: FeePaymentRecord): Promise<RecordResult> => {
      if (recorded.has(p.sessionId)) return 'duplicate';
      recorded.set(p.sessionId, p);
      return 'recorded';
    });
    const body = JSON.stringify(sessionEvent());
    const sig = await signed(body);
    const first = await run(body, sig, record);
    const retry = await run(body, sig, record);
    expect(first).toEqual({ status: 200, body: { received: true, result: 'recorded' } });
    expect(retry).toEqual({ status: 200, body: { received: true, result: 'duplicate' } });
    expect(recorded.size).toBe(1);
    expect(recorded.get('cs_test_1')).toMatchObject({ userId: USER, year: 2027, amountCents: 3100 });
  });

  it('answers 200 to events it ignores, without recording', async () => {
    const record = jest.fn();
    const body = JSON.stringify(sessionEvent({ payment_status: 'unpaid' }));
    const res = await run(body, await signed(body), record);
    expect(res.status).toBe(200);
    expect(record).not.toHaveBeenCalled();
  });

  it('is 500 when recording fails, so Stripe retries', async () => {
    const body = JSON.stringify(sessionEvent());
    const res = await run(body, await signed(body), () => Promise.reject(new Error('db down')));
    expect(res.status).toBe(500);
  });
});
