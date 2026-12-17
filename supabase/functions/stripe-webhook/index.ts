// Stripe webhook: records membership fees paid online (Checkout) in membership_fees, exactly where
// an admin's manual tick goes, with the Stripe session id (idempotent: retries change nothing).
// Deployed with --no-verify-jwt (Stripe sends no Supabase JWT): every request must carry a valid
// Stripe-Signature for STRIPE_WEBHOOK_SECRET, else 400. 503 while the secret is not set.
// Events: checkout.session.completed, checkout.session.async_payment_succeeded,
// checkout.session.async_payment_failed. See docs/STRIPE.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { handleWebhook, type RecordResult } from '../_shared/stripeFees.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  // Signed over the exact bytes Stripe sent: read the raw text before any JSON parsing.
  const rawBody = await req.text();
  const res = await handleWebhook({
    rawBody,
    signature: req.headers.get('Stripe-Signature'),
    webhookSecret: Deno.env.get('STRIPE_SECRET_KEY') ? webhookSecret : null,
    nowSeconds: Math.floor(Date.now() / 1000),
    subtle: crypto.subtle,
    log: (m) => console.log('[stripe-webhook]', m),
    record: async (p) => {
      const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      const { data, error } = await admin.rpc('record_stripe_fee', {
        p_user: p.userId,
        p_year: p.year,
        p_session_id: p.sessionId,
        p_payment_intent: p.paymentIntent,
        p_amount_cents: p.amountCents,
        p_paid_on: p.paidOn,
      });
      if (error) throw new Error(error.message);
      return data as RecordResult;
    },
  });
  return new Response(JSON.stringify(res.body), { status: res.status, headers: { 'Content-Type': 'application/json' } });
});
