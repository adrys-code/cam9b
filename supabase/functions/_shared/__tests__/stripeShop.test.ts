import type { PricedLine } from '../shopCatalogue';
import { FEE_KIND, handleWebhook, signPayload, type RecordResult, type StripeApi, type StripeSession } from '../stripeFees';
import {
  handleShopEvent,
  isShopEvent,
  lineName,
  SHOP_KIND,
  shopCheckoutForm,
  shopRefundForm,
  shopRefundKey,
  shopReturnUrls,
  shopWebhookAction,
  startShopCheckout,
  type ShopRecordResult,
  type ShopWebhookDeps,
} from '../stripeShop';

const subtle = globalThis.crypto.subtle;
const SECRET = 'whsec_fake';
const NOW = 1_800_000_000;
const USER = '00000000-0000-4000-8000-0000000000a1';
const ORDER = '00000000-0000-4000-8000-0000000000b7';

const POLAR_LINE: PricedLine = {
  product_id: 'p-polar',
  product_name: 'Polar CAM 9B',
  model: 'Home',
  color: 'navy',
  color_name: 'Gris marí',
  size: 'M',
  photo: '/productes/producte_polar_3.jpg',
  quantity: 1,
  unit_price_cents: 3500,
};
const BUF_LINE: PricedLine = { ...POLAR_LINE, product_id: 'p-buf', product_name: 'Buf Rocobloc', model: '', color: '', color_name: '', size: '', quantity: 2, unit_price_cents: 800 };

describe('shopReturnUrls', () => {
  it('returns to the order page or the cart, on our own sites only', () => {
    expect(shopReturnUrls(ORDER, 'https://pr-140.cam9b.pages.dev', 'https://cam9b.pages.dev')).toEqual({
      successUrl: `https://pr-140.cam9b.pages.dev/botiga/comanda/${ORDER}?pagament=ok`,
      cancelUrl: 'https://pr-140.cam9b.pages.dev/botiga/carret?pagament=cancel',
    });
    expect(shopReturnUrls(ORDER, 'https://evil.example', null).successUrl).toBe(`https://cam9b.pages.dev/botiga/comanda/${ORDER}?pagament=ok`);
  });
});

describe('shopCheckoutForm', () => {
  it('charges the server prices, tagged as a shop order', () => {
    const f = shopCheckoutForm({
      orderId: ORDER,
      orderNumber: 7,
      userId: USER,
      email: 'pep@test.cat',
      lines: [POLAR_LINE, BUF_LINE],
      handlingCents: 0,
      successUrl: 'https://cam9b.pages.dev/ok',
      cancelUrl: 'https://cam9b.pages.dev/ko',
      paymentMethods: ['card', 'sepa_debit'],
    });
    expect(f.get('allowed_payment_method_types[0]')).toBe('card');
    expect(f.get('allowed_payment_method_types[1]')).toBe('sepa_debit');
    expect(f.get('line_items[0][price_data][product_data][name]')).toBe('Polar CAM 9B · Home · Gris marí · M');
    expect(f.get('line_items[0][price_data][unit_amount]')).toBe('3500');
    expect(f.get('line_items[1][quantity]')).toBe('2');
    expect(f.get('line_items[1][price_data][product_data][name]')).toBe('Buf Rocobloc');
    expect(f.get('metadata[kind]')).toBe(SHOP_KIND);
    expect(f.get('metadata[order_id]')).toBe(ORDER);
    expect(f.get('payment_intent_data[metadata][order_id]')).toBe(ORDER);
    expect(f.get('payment_intent_data[description]')).toBe('Botiga CAM 9B · Comanda B-0007');
    expect(lineName(BUF_LINE)).toBe('Buf Rocobloc');
  });

  it('adds the handling fee as its own line «Despeses de gestió», and none when it is 0', () => {
    const base = {
      orderId: ORDER,
      orderNumber: 7,
      userId: USER,
      email: 'pep@test.cat',
      lines: [POLAR_LINE, BUF_LINE],
      successUrl: 'https://cam9b.pages.dev/ok',
      cancelUrl: 'https://cam9b.pages.dev/ko',
      paymentMethods: ['card'],
    };
    const f = shopCheckoutForm({ ...base, handlingCents: 500 });
    expect(f.get('line_items[2][quantity]')).toBe('1');
    expect(f.get('line_items[2][price_data][currency]')).toBe('eur');
    expect(f.get('line_items[2][price_data][unit_amount]')).toBe('500');
    expect(f.get('line_items[2][price_data][product_data][name]')).toBe('Despeses de gestió');
    const none = shopCheckoutForm({ ...base, handlingCents: 0 });
    expect(none.get('line_items[2][quantity]')).toBeNull();
    expect([...none.keys()].some((k) => k.startsWith('line_items[2]'))).toBe(false);
  });

  it('never sends the removed payment_method_types parameter (Stripe API 2026-09-30)', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'stripeShop.ts'), 'utf8');
    expect(src).not.toMatch(/[`'"]payment_method_types\[/);
  });
});

const sessionFor = (id: string, over: Partial<StripeSession> = {}): StripeSession => ({
  id,
  url: `https://checkout.stripe.com/c/pay/${id}`,
  status: 'open',
  payment_status: 'unpaid',
  ...over,
});

function setup(over: Partial<StripeApi> = {}) {
  const stripe = {
    create: jest.fn<ReturnType<StripeApi['create']>, Parameters<StripeApi['create']>>(async () => ({ ok: true, session: sessionFor('cs_new') })),
    retrieve: jest.fn<ReturnType<StripeApi['retrieve']>, Parameters<StripeApi['retrieve']>>(async (id) => sessionFor(id)),
    expire: jest.fn<ReturnType<StripeApi['expire']>, Parameters<StripeApi['expire']>>(async (id) => sessionFor(id, { status: 'expired' })),
    ...over,
  };
  const openOrder = jest.fn(async () => ({ id: ORDER, number: 7 }));
  const sessionEvent = jest.fn(async () => undefined);
  const go = (pending: { orderId: string; sessionId: string }[] = [], methods = ['card', 'sepa_debit'], lines = [POLAR_LINE], handlingCents = 0) =>
    startShopCheckout({
      lines,
      handlingCents,
      pending,
      userId: USER,
      email: 'pep@test.cat',
      origin: 'https://cam9b.pages.dev',
      siteUrl: 'https://cam9b.pages.dev',
      paymentMethods: methods,
      stripe,
      openOrder,
      sessionEvent,
    });
  return { stripe, openOrder, sessionEvent, go };
}

describe('startShopCheckout', () => {
  it('opens an order and its Checkout Session', async () => {
    const { go, openOrder, sessionEvent, stripe } = setup();
    expect(await go()).toEqual({ status: 200, body: { url: 'https://checkout.stripe.com/c/pay/cs_new', orderId: ORDER } });
    expect(openOrder).toHaveBeenCalledWith([POLAR_LINE], 0);
    expect((stripe.create as jest.Mock).mock.calls[0][0].get('success_url')).toBe(`https://cam9b.pages.dev/botiga/comanda/${ORDER}?pagament=ok`);
    expect(sessionEvent).toHaveBeenCalledWith(ORDER, 'cs_new', 'attach');
  });

  it('opens the order with the handling fee and charges the same fee, so the payment matches the total', async () => {
    const { go, openOrder, stripe } = setup();
    await go([], ['card'], [POLAR_LINE], 500);
    expect(openOrder).toHaveBeenCalledWith([POLAR_LINE], 500);
    const form = (stripe.create as jest.Mock).mock.calls[0][0] as URLSearchParams;
    expect(form.get('line_items[1][price_data][product_data][name]')).toBe('Despeses de gestió');
    expect(form.get('line_items[1][price_data][unit_amount]')).toBe('500');
  });

  it('refuses an empty cart', async () => {
    const { go, openOrder } = setup();
    expect(await go([], undefined, [])).toEqual({ status: 409, body: { error: 'empty' } });
    expect(openOrder).not.toHaveBeenCalled();
  });

  it('expires the earlier open session and cancels its order first', async () => {
    const { go, stripe, sessionEvent } = setup();
    expect((await go([{ orderId: 'old', sessionId: 'cs_old' }])).status).toBe(200);
    expect(stripe.expire).toHaveBeenCalledWith('cs_old');
    expect(sessionEvent).toHaveBeenNthCalledWith(1, 'old', 'cs_old', 'release');
  });

  it('opens nothing new when an earlier session was just paid or is confirming', async () => {
    const paid = setup({ retrieve: jest.fn(async (id: string) => sessionFor(id, { status: 'complete', payment_status: 'paid' })) });
    expect(await paid.go([{ orderId: 'old', sessionId: 'cs_old' }])).toEqual({ status: 409, body: { error: 'paid' } });
    expect(paid.openOrder).not.toHaveBeenCalled();
    const sepa = setup({ retrieve: jest.fn(async (id: string) => sessionFor(id, { status: 'complete', payment_status: 'unpaid' })) });
    expect(await sepa.go([{ orderId: 'old', sessionId: 'cs_old' }])).toEqual({ status: 409, body: { error: 'processing' } });
  });

  it('never opens a second session when the earlier one cannot be read or expired', async () => {
    const unreadable = setup({ retrieve: jest.fn(async () => Promise.reject(new Error('timeout'))) });
    expect((await unreadable.go([{ orderId: 'old', sessionId: 'cs_old' }])).status).toBe(502);
    expect(unreadable.openOrder).not.toHaveBeenCalled();
    const stuck = setup({ expire: jest.fn(async () => null) });
    expect((await stuck.go([{ orderId: 'old', sessionId: 'cs_old' }])).status).toBe(502);
    expect(stuck.openOrder).not.toHaveBeenCalled();
  });

  it('retries with card only when a payment method is refused', async () => {
    const create = jest
      .fn<ReturnType<StripeApi['create']>, Parameters<StripeApi['create']>>()
      .mockResolvedValueOnce({ ok: false, status: 400, error: { message: 'The payment method type provided: sepa_debit is invalid.' } })
      .mockResolvedValueOnce({ ok: true, session: sessionFor('cs_card') });
    const { go } = setup({ create });
    expect((await go()).status).toBe(200);
    expect(create.mock.calls[1][0].get('allowed_payment_method_types[0]')).toBe('card');
    expect(create.mock.calls[1][0].get('allowed_payment_method_types[1]')).toBeNull();
  });

  it('cancels the new order when no session can be created', async () => {
    const { go, sessionEvent } = setup({ create: jest.fn(async () => ({ ok: false as const, status: 401, error: { message: 'bad key' } })) });
    expect(await go()).toEqual({ status: 502, body: { error: 'stripe' } });
    expect(sessionEvent).toHaveBeenCalledWith(ORDER, null, 'release');
  });
});

const shopEvent = (type = 'checkout.session.completed', over: Record<string, unknown> = {}) => ({
  id: 'evt_1',
  type,
  created: NOW,
  data: {
    object: {
      id: 'cs_shop',
      payment_status: 'paid',
      payment_intent: 'pi_shop',
      amount_total: 5100,
      metadata: { kind: SHOP_KIND, order_id: ORDER, user_id: USER },
      ...over,
    },
  },
});

describe('shopWebhookAction', () => {
  it('records a paid session, tracks a delayed one and releases the rest', () => {
    expect(shopWebhookAction(shopEvent())).toEqual({
      kind: 'record',
      payment: { orderId: ORDER, sessionId: 'cs_shop', paymentIntent: 'pi_shop', amountCents: 5100, paidAt: new Date(NOW * 1000).toISOString() },
    });
    expect(shopWebhookAction(shopEvent('checkout.session.completed', { payment_status: 'unpaid' }))).toEqual({
      kind: 'processing',
      session: { orderId: ORDER, sessionId: 'cs_shop' },
    });
    expect(shopWebhookAction(shopEvent('checkout.session.async_payment_succeeded')).kind).toBe('record');
    expect(shopWebhookAction(shopEvent('checkout.session.expired')).kind).toBe('release');
    expect(shopWebhookAction(shopEvent('checkout.session.async_payment_failed')).kind).toBe('release');
    expect(shopWebhookAction(shopEvent('charge.refunded')).kind).toBe('ignore');
    expect(shopWebhookAction(shopEvent(undefined, { metadata: { kind: SHOP_KIND, order_id: 'nope' } })).kind).toBe('ignore');
    expect(isShopEvent(shopEvent())).toBe(true);
    expect(isShopEvent(shopEvent(undefined, { metadata: { kind: FEE_KIND } }))).toBe(false);
  });
});

describe('handleShopEvent', () => {
  const deps = (over: Partial<ShopWebhookDeps> = {}): ShopWebhookDeps & { [k: string]: jest.Mock } =>
    ({
      record: jest.fn(async (): Promise<ShopRecordResult> => 'recorded'),
      session: jest.fn(async () => undefined),
      refund: jest.fn(async () => 're_1'),
      notifyPaid: jest.fn(async () => undefined),
      ...over,
    }) as never;

  it('marks the order paid and sends the notices', async () => {
    const d = deps();
    expect(await handleShopEvent(shopEvent(), d)).toEqual({ status: 200, body: { received: true, result: 'recorded' } });
    expect(d.notifyPaid).toHaveBeenCalledWith(ORDER);
    expect(d.refund).not.toHaveBeenCalled();
  });

  it('a failing email never makes Stripe retry', async () => {
    const d = deps({ notifyPaid: jest.fn(async () => Promise.reject(new Error('smtp'))) });
    expect((await handleShopEvent(shopEvent(), d)).status).toBe(200);
  });

  it('refunds a payment that cannot belong to an order, once per session', async () => {
    const d = deps({ record: jest.fn(async (): Promise<ShopRecordResult> => 'refund') });
    expect(await handleShopEvent(shopEvent(), d)).toEqual({ status: 200, body: { received: true, result: 'refund', refund: 're_1' } });
    expect(d.refund).toHaveBeenCalledWith({ paymentIntent: 'pi_shop', sessionId: 'cs_shop', orderId: ORDER });
    expect(d.notifyPaid).not.toHaveBeenCalled();
    expect(shopRefundKey('cs_shop')).toBe('shop-refund-cs_shop');
    expect(shopRefundForm({ paymentIntent: 'pi_shop', sessionId: 'cs_shop', orderId: ORDER }).get('payment_intent')).toBe('pi_shop');
  });

  it('answers 500 when recording or refunding fails, so Stripe retries', async () => {
    expect((await handleShopEvent(shopEvent(), deps({ record: jest.fn(async () => Promise.reject(new Error('db'))) }))).status).toBe(500);
    const failing = deps({ record: jest.fn(async (): Promise<ShopRecordResult> => 'refund'), refund: jest.fn(async () => Promise.reject(new Error('x'))) });
    expect((await handleShopEvent(shopEvent(), failing)).status).toBe(500);
  });

  it('releases an expired session and tracks a delayed payment', async () => {
    const d = deps();
    await handleShopEvent(shopEvent('checkout.session.expired'), d);
    await handleShopEvent(shopEvent('checkout.session.completed', { payment_status: 'unpaid' }), d);
    expect(d.session).toHaveBeenNthCalledWith(1, { orderId: ORDER, sessionId: 'cs_shop' }, 'release');
    expect(d.session).toHaveBeenNthCalledWith(2, { orderId: ORDER, sessionId: 'cs_shop' }, 'processing');
  });
});

describe('one webhook endpoint for fees and shop', () => {
  const signed = async (body: string) => `t=${NOW},v1=${await signPayload(body, NOW, SECRET, subtle)}`;
  const feeDeps = () => ({
    record: jest.fn(async (): Promise<RecordResult> => 'recorded'),
    session: jest.fn(async () => undefined),
    refund: jest.fn(async () => 're_fee'),
  });
  const other = (d: ShopWebhookDeps) => async (event: Parameters<typeof handleShopEvent>[0]) => (isShopEvent(event) ? handleShopEvent(event, d) : null);

  it('sends shop sessions to the shop and leaves fee sessions to the fees', async () => {
    const shop = { record: jest.fn(async (): Promise<ShopRecordResult> => 'recorded'), session: jest.fn(), refund: jest.fn(), notifyPaid: jest.fn(async () => undefined) };
    const fees = feeDeps();
    const shopBody = JSON.stringify(shopEvent());
    const res = await handleWebhook({ rawBody: shopBody, signature: await signed(shopBody), webhookSecret: SECRET, nowSeconds: NOW, subtle, ...fees, other: other(shop) });
    expect(res).toEqual({ status: 200, body: { received: true, result: 'recorded' } });
    expect(fees.record).not.toHaveBeenCalled();

    const feeBody = JSON.stringify(shopEvent(undefined, { metadata: { kind: FEE_KIND, user_id: USER, year: '2027' }, amount_total: 3000 }));
    const feeRes = await handleWebhook({ rawBody: feeBody, signature: await signed(feeBody), webhookSecret: SECRET, nowSeconds: NOW, subtle, ...fees, other: other(shop) });
    expect(feeRes.status).toBe(200);
    expect(fees.record).toHaveBeenCalledTimes(1);
    expect(shop.record).toHaveBeenCalledTimes(1);
  });

  it('checks the signature before the shop sees anything', async () => {
    const shop = { record: jest.fn(), session: jest.fn(), refund: jest.fn(), notifyPaid: jest.fn() };
    const body = JSON.stringify(shopEvent());
    const res = await handleWebhook({ rawBody: body, signature: 't=1,v1=00', webhookSecret: SECRET, nowSeconds: NOW, subtle, ...feeDeps(), other: other(shop as never) });
    expect(res.status).toBe(400);
    expect(shop.record).not.toHaveBeenCalled();
  });
});
