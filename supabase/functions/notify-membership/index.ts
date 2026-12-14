// Sends membership emails. Invoked by the app after a request is created / decided.
// Callers are verified: new_request must come from the requester, decisions from an admin.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

import { buildMembershipEmail, type MembershipEmailKind } from '../_shared/membershipEmail.ts';

const SITE_URL = Deno.env.get('SITE_URL') ?? 'http://localhost:8081';
const SMTP_HOST = Deno.env.get('SMTP_HOST');

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

async function send(to: string[], subject: string, text: string) {
  if (!SMTP_HOST) {
    console.log('[notify-membership] SMTP not configured, would send', { to, subject });
    return;
  }
  // Supabase Edge Functions block ports 25 and 587: use 465 (implicit TLS).
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(Deno.env.get('SMTP_PORT') ?? 465),
    secure: true,
    auth: { user: Deno.env.get('SMTP_USER'), pass: Deno.env.get('SMTP_PASS') },
  });
  await transport.sendMail({ from: Deno.env.get('SMTP_FROM') ?? Deno.env.get('SMTP_USER'), to, subject, text });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { requestId, kind } = (await req.json()) as { requestId: string; kind: MembershipEmailKind };
    if (!requestId || !['new_request', 'approved', 'rejected'].includes(kind)) return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'unauthorized' }, 401);

    const { data: request } = await admin.from('membership_requests').select('*').eq('id', requestId).single();
    if (!request) return json({ error: 'not found' }, 404);
    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', caller.user.id).single();
    const callerIsAdmin = callerProfile?.role === 'admin';

    if (kind === 'new_request') {
      if (request.user_id !== caller.user.id || request.status !== 'pending') return json({ error: 'forbidden' }, 403);
      const { data: admins } = await admin.from('profiles').select('id, language').eq('role', 'admin');
      for (const a of admins ?? []) {
        const { data: u } = await admin.auth.admin.getUserById(a.id);
        if (!u.user?.email) continue;
        const m = buildMembershipEmail('new_request', a.language === 'es' ? 'es' : 'ca', request.full_name, SITE_URL);
        await send([u.user.email], m.subject, m.text);
      }
      return json({ ok: true });
    }

    if (!callerIsAdmin || request.status !== kind) return json({ error: 'forbidden' }, 403);
    const { data: requester } = await admin.from('profiles').select('language, full_name').eq('id', request.user_id).single();
    const { data: u } = await admin.auth.admin.getUserById(request.user_id);
    if (u.user?.email) {
      const m = buildMembershipEmail(kind, requester?.language === 'es' ? 'es' : 'ca', requester?.full_name || request.full_name, SITE_URL);
      await send([u.user.email], m.subject, m.text);
    }
    return json({ ok: true });
  } catch (e) {
    console.error('[notify-membership]', e);
    return json({ error: 'internal' }, 500);
  }
});
