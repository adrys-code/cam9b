// Sends membership emails. Invoked by the app after a request is created / decided.
// Callers are verified: new_request must come from the requester, decisions from an admin.
// new_request is sent once per request: notified_at is claimed atomically before sending, so the
// app may ask again (e.g. after confirming a one-step join sign-up) without spamming the admins.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { send as sendMail } from '../_shared/mailer.ts';
import { buildMembershipEmail, type MembershipEmailKind } from '../_shared/membershipEmail.ts';
import { ADMIN_RECIPIENT_COLUMNS, adminChannels } from '../_shared/adminNotices.ts';
import { pushToUser } from '../_shared/pushSender.ts';

const SITE_URL = Deno.env.get('SITE_URL') ?? 'http://localhost:8081';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

function send(to: string[], m: { subject: string; text: string; html: string }) {
  return sendMail(to, m.subject, m.text, 'notify-membership', m.html);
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
      const { data: claimed } = await admin
        .from('membership_requests')
        .update({ notified_at: new Date().toISOString() })
        .eq('id', requestId)
        .is('notified_at', null)
        .select('id');
      if (!claimed?.length) return json({ skipped: true });
      const { data: admins } = await admin.from('profiles').select(ADMIN_RECIPIENT_COLUMNS).eq('role', 'admin');
      for (const a of admins ?? []) {
        const to = adminChannels(a);
        const { data: u } = await admin.auth.admin.getUserById(a.id);
        const m = buildMembershipEmail('new_request', a.language === 'es' ? 'es' : 'ca', request.full_name, SITE_URL, caller.user.email);
        // Push and email at once: the push no longer waits for the slower SMTP send.
        await Promise.all([
          to.email && u.user?.email ? send([u.user.email], m) : null,
          to.push ? pushToUser(admin, a.id, m.subject, '/admin/requests', 'notify-membership') : null,
        ]);
      }
      return json({ ok: true });
    }

    if (!callerIsAdmin || request.status !== kind) return json({ error: 'forbidden' }, 403);
    const { data: requester } = await admin.from('profiles').select('language, full_name').eq('id', request.user_id).single();
    const { data: u } = await admin.auth.admin.getUserById(request.user_id);
    const m = buildMembershipEmail(kind, requester?.language === 'es' ? 'es' : 'ca', requester?.full_name || request.full_name, SITE_URL);
    await Promise.all([
      u.user?.email ? send([u.user.email], m) : null,
      pushToUser(admin, request.user_id, m.subject, kind === 'approved' ? '/' : '/membership', 'notify-membership'),
    ]);
    return json({ ok: true });
  } catch (e) {
    console.error('[notify-membership]', e);
    return json({ error: 'internal' }, 500);
  }
});
