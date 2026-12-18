// Online payment of the yearly membership fee (Stripe Checkout) for the signed-in member.
// POST { action: 'status' }   → { enabled: true, quote } (what they owe for the year, or why not)
// POST { action: 'checkout' } → { url } of the member's Checkout Session: the open one when it is
//                               still valid, else a new one (the old one expired first). 409 when
//                               there is nothing to pay: paid, SEPA processing, no form...
// 503 { enabled: false } while STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET are not set: the profile
// then shows no pay button. The year is the newest one opened in Tresoreria (membership_fee_years,
// read here: the app never sends a year) and the amount is computed here from that year's club
// quota (membership_fee_years.amount_cents) and licence prices (licence_prices), both set in
// Tresoreria; never sent by the app. No handling fee here: «Despeses de gestió» applies only to
// Botiga orders (shop-checkout), so the fee's breakdown always has handlingCents = 0. The payment
// is recorded by stripe-webhook. See docs/STRIPE.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { catalogueFromRows } from '../_shared/licenceCatalogue.ts';
import {
  feeQuote,
  openFeeYear,
  returnUrls,
  startCheckout,
  stripeConfig,
  type PendingSession,
  type StripeApi,
  type StripeError,
  type StripeSession,
} from '../_shared/stripeFees.ts';

const STRIPE = 'https://api.stripe.com/v1/checkout/sessions';

/** The Checkout Sessions API with the account's key (create, retrieve, expire). */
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
      if (!res.ok) console.error('[fee-checkout] expire', id, res.status, json.error?.message);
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
    const { action } = (await req.json().catch(() => ({}))) as { action?: string };
    if (action !== 'status' && action !== 'checkout') return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    const user = caller.user;
    if (!user) return json({ error: 'unauthorized' }, 401);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).single();
    if (profile?.role !== 'member' && profile?.role !== 'admin') return json({ error: 'forbidden' }, 403);

    // The year Tresoreria has opened last; nothing to pay (409 on checkout) while none is open.
    const opened = await admin.from('membership_fee_years').select('year, amount_cents').order('year', { ascending: false }).limit(1);
    if (opened.error) throw opened.error;
    const year = openFeeYear(opened.data);
    if (year === null) {
      const quote = feeQuote({ year, catalogue: null, paid: false, licence: undefined, handlingFeeCents: 0 });
      return action === 'status' ? json({ enabled: true, quote }) : json({ error: quote.status }, 409);
    }
    const [fee, licence, open, prices] = await Promise.all([
      admin.from('membership_fees').select('paid_on').eq('user_id', user.id).eq('year', year).maybeSingle(),
      admin.from('member_licences').select('federation, code').eq('user_id', user.id).eq('year', year).maybeSingle(),
      admin.from('stripe_fee_sessions').select('session_id, status').eq('user_id', user.id).eq('year', year).maybeSingle(),
      admin.from('licence_prices').select('year, federation, code, cents').eq('year', year),
    ]);
    if (fee.error || licence.error || open.error || prices.error) {
      throw fee.error ?? licence.error ?? open.error ?? prices.error;
    }
    // The year's club quota (its Tresoreria amount) and licence prices: null unless both are there.
    const catalogue = catalogueFromRows(year, opened.data?.[0]?.amount_cents, prices.data);
    const pending: PendingSession | null = open.data
      ? { sessionId: open.data.session_id, status: open.data.status === 'processing' ? 'processing' : 'open' }
      : null;
    const quote = feeQuote({
      year,
      catalogue,
      paid: !!fee.data,
      processing: pending?.status === 'processing',
      licence: licence.data ?? undefined,
      // The handling fee is charged on Botiga orders only, never on the membership fee.
      handlingFeeCents: 0,
    });

    if (action === 'status') return json({ enabled: true, quote });

    const { successUrl, cancelUrl } = returnUrls(req.headers.get('Origin'), Deno.env.get('SITE_URL'));
    const res = await startCheckout({
      quote,
      pending,
      userId: user.id,
      email: user.email,
      successUrl,
      cancelUrl,
      paymentMethods: config.paymentMethods,
      stripe: stripeApi(config.secretKey),
      savePending: async (p) => {
        const { error } = await admin
          .from('stripe_fee_sessions')
          .upsert({ user_id: user.id, year, session_id: p.sessionId, status: p.status, updated_at: new Date().toISOString() });
        if (error) throw error;
      },
      log: (m) => console.error('[fee-checkout]', m),
    });
    return json(res.body, res.status);
  } catch (e) {
    console.error('[fee-checkout]', e);
    return json({ error: 'internal' }, 500);
  }
});
