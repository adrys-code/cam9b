// Online payment of the yearly membership fee (Stripe Checkout) for the signed-in member.
// POST { action: 'status' }   → { enabled: true, quote } (what they owe for the year, or why not)
// POST { action: 'checkout' } → { url } of a new Checkout Session (409 when there is nothing to pay)
// 503 { enabled: false } while STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET are not set: the profile
// then shows no pay button. The amount is computed here (catalogue + handling fee), never sent by
// the app. The payment is recorded by stripe-webhook. See docs/STRIPE.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { LICENCE_YEAR } from '../_shared/licenceCatalogue.ts';
import { checkoutForm, feeQuote, returnUrls, stripeConfig } from '../_shared/stripeFees.ts';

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

    const year = LICENCE_YEAR;
    const [fee, licence, settings] = await Promise.all([
      admin.from('membership_fees').select('paid_on').eq('user_id', user.id).eq('year', year).maybeSingle(),
      admin.from('member_licences').select('federation, code').eq('user_id', user.id).eq('year', year).maybeSingle(),
      admin.from('payment_settings').select('handling_fee_cents').maybeSingle(),
    ]);
    if (fee.error || licence.error || settings.error) throw fee.error ?? licence.error ?? settings.error;
    const quote = feeQuote({
      year,
      paid: !!fee.data,
      licence: licence.data ?? undefined,
      handlingFeeCents: settings.data?.handling_fee_cents ?? 0,
    });

    if (action === 'status') return json({ enabled: true, quote });
    if (quote.status !== 'payable') return json({ error: quote.status }, 409);

    const { successUrl, cancelUrl } = returnUrls(req.headers.get('Origin'), Deno.env.get('SITE_URL'));
    const form = checkoutForm({
      userId: user.id,
      email: user.email,
      year,
      lines: quote.lines,
      successUrl,
      cancelUrl,
      paymentMethods: config.paymentMethods,
    });
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const session = (await res.json()) as { url?: string; error?: { message?: string } };
    if (!res.ok || !session.url) {
      console.error('[fee-checkout] stripe', res.status, session.error?.message);
      return json({ error: 'stripe' }, 502);
    }
    return json({ url: session.url });
  } catch (e) {
    console.error('[fee-checkout]', e);
    return json({ error: 'internal' }, 500);
  }
});
