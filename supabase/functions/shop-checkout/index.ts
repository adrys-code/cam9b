// Botiga checkout (Stripe Checkout) for the signed-in user's cart (any registered user, member or
// not). POST {} → { url, orderId } of a new Checkout Session for a new order; 409 when the cart is
// empty, has a product that is gone (`unavailable`) or a variant that no longer exists
// (`invalid`), or an earlier payment was just made (`paid` / `processing`). 503 { enabled: false }
// while STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET are not set. The cart is read here and priced
// from shop_products (the app never sends a price), plus the handling fee set in Admin › Botiga
// (payment_settings.handling_fee_cents) as its own line «Despeses de gestió»: read once here, it is
// both the order's handling_cents (part of its total) and the Checkout line, so the payment matches
// the order. stripe-webhook records the payment. See docs/STRIPE.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { priceCart, productFromRow, type CartItem } from '../_shared/shopCatalogue.ts';
import { stripeConfig, type StripeApi, type StripeError, type StripeSession } from '../_shared/stripeFees.ts';
import { startShopCheckout } from '../_shared/stripeShop.ts';

const STRIPE = 'https://api.stripe.com/v1/checkout/sessions';

function stripeApi(secretKey: string): StripeApi {
  const call = async (url: string, method: 'GET' | 'POST', body?: URLSearchParams) => {
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body?.toString(),
    });
    return { res, json: (await res.json().catch(() => ({}))) as StripeSession & { error?: StripeError } };
  };
  return {
    async create(form) {
      const { res, json } = await call(STRIPE, 'POST', form);
      return res.ok ? { ok: true, session: json } : { ok: false, status: res.status, error: json.error };
    },
    async retrieve(id) {
      const { res, json } = await call(`${STRIPE}/${encodeURIComponent(id)}`, 'GET');
      if (res.ok) return json;
      if (res.status === 404) return null;
      throw new Error(`retrieve ${id}: ${res.status} ${json.error?.message ?? ''}`);
    },
    async expire(id) {
      const { res, json } = await call(`${STRIPE}/${encodeURIComponent(id)}/expire`, 'POST');
      if (!res.ok) console.error('[shop-checkout] expire', id, res.status, json.error?.message);
      return res.ok ? json : null;
    },
  };
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const config = stripeConfig((k) => Deno.env.get(k));
  if (!config) return json({ enabled: false }, 503);
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    const user = caller.user;
    if (!user) return json({ error: 'unauthorized' }, 401);

    const [cart, profile, pending, settings] = await Promise.all([
      admin.from('shop_cart_items').select('product_id, model, color, size, quantity').eq('user_id', user.id).order('added_at'),
      admin.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
      admin.from('shop_orders').select('id, stripe_session_id').eq('user_id', user.id).eq('status', 'pending').not('stripe_session_id', 'is', null),
      admin.from('payment_settings').select('handling_fee_cents').maybeSingle(),
    ]);
    if (cart.error || profile.error || pending.error || settings.error) throw cart.error ?? profile.error ?? pending.error ?? settings.error;
    const items: CartItem[] = (cart.data ?? []).map((r) => ({ productId: r.product_id, model: r.model, color: r.color, size: r.size, quantity: r.quantity }));
    const ids = [...new Set(items.map((i) => i.productId))];
    const products = ids.length
      ? await admin.from('shop_products').select('id, slug, name, description, price_cents, active, sort, options, photos, specs').in('id', ids)
      : { data: [], error: null };
    if (products.error) throw products.error;
    const priced = priceCart((products.data ?? []).map(productFromRow), items);
    if (!priced.ok) return json({ error: priced.error }, 409);

    const res = await startShopCheckout({
      lines: priced.lines,
      handlingCents: settings.data?.handling_fee_cents ?? 0,
      pending: (pending.data ?? []).map((o) => ({ orderId: o.id, sessionId: o.stripe_session_id as string })),
      userId: user.id,
      email: user.email,
      origin: req.headers.get('Origin'),
      siteUrl: Deno.env.get('SITE_URL'),
      paymentMethods: config.paymentMethods,
      stripe: stripeApi(config.secretKey),
      openOrder: async (lines, handlingCents) => {
        const { data: id, error } = await admin.rpc('shop_open_order', {
          p_user: user.id,
          p_buyer_name: profile.data?.full_name ?? '',
          p_lines: lines,
          p_handling_cents: handlingCents,
        });
        if (error) throw error;
        const { data: order, error: readError } = await admin.from('shop_orders').select('id, number').eq('id', id).single();
        if (readError) throw readError;
        return order;
      },
      sessionEvent: async (orderId, sessionId, event) => {
        const { error } = await admin.rpc('shop_session_event', { p_order: orderId, p_session_id: sessionId, p_event: event });
        if (error) throw error;
      },
      log: (m) => console.error('[shop-checkout]', m),
    });
    return json(res.body, res.status);
  } catch (e) {
    console.error('[shop-checkout]', e);
    return json({ error: 'internal' }, 500);
  }
});
