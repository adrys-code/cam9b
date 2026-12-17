// Stripe webhook: records membership fees paid online (Checkout) in membership_fees, exactly where
// an admin's manual tick goes, with the Stripe ids and the split (club quota / federation licence /
// handling fee) frozen at checkout (idempotent: retries change nothing). A payment for a fee that
// is already paid is refunded automatically (POST /v1/refunds, idempotent per session). SEPA
// payments in flight are tracked in stripe_fee_sessions so nobody starts a second payment.
// Deployed with --no-verify-jwt (Stripe sends no Supabase JWT): every request must carry a valid
// Stripe-Signature for STRIPE_WEBHOOK_SECRET, else 400. 503 while the secret is not set.
// Events: checkout.session.completed, checkout.session.async_payment_succeeded,
// checkout.session.async_payment_failed, checkout.session.expired. See docs/STRIPE.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { handleWebhook, refundForm, refundKey, type RecordResult } from '../_shared/stripeFees.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  // Signed over the exact bytes Stripe sent: read the raw text before any JSON parsing.
  const rawBody = await req.text();
  const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const res = await handleWebhook({
    rawBody,
    signature: req.headers.get('Stripe-Signature'),
    webhookSecret: Deno.env.get('STRIPE_SECRET_KEY') ? webhookSecret : null,
    nowSeconds: Math.floor(Date.now() / 1000),
    subtle: crypto.subtle,
    log: (m) => console.log('[stripe-webhook]', m),
    record: async (p) => {
      const b = p.breakdown;
      const { data, error } = await admin().rpc('record_stripe_fee', {
        p_user: p.userId,
        p_year: p.year,
        p_session_id: p.sessionId,
        p_payment_intent: p.paymentIntent,
        p_amount_cents: p.amountCents,
        p_paid_on: p.paidOn,
        p_club_cents: b?.clubCents ?? null,
        p_licence_cents: b?.licenceCents ?? null,
        p_handling_cents: b?.handlingCents ?? null,
        p_licence_federation: b?.federation ?? null,
        p_licence_code: b?.code ?? null,
      });
      if (error) throw new Error(error.message);
      return data as RecordResult;
    },
    session: async (s, event) => {
      const { error } = await admin().rpc('stripe_fee_session_event', {
        p_user: s.userId,
        p_year: s.year,
        p_session_id: s.sessionId,
        p_event: event,
      });
      if (error) throw new Error(error.message);
    },
    refund: async (r) => {
      const res = await fetch('https://api.stripe.com/v1/refunds', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': refundKey(r.sessionId),
        },
        body: refundForm(r).toString(),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
      if (!res.ok || !body.id) throw new Error(`refund ${res.status} ${body.error?.message ?? ''}`);
      return body.id;
    },
  });
  return new Response(JSON.stringify(res.body), { status: res.status, headers: { 'Content-Type': 'application/json' } });
});
