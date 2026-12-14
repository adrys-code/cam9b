// Sends event participation emails. Invoked by the app after a sign-up, a decision or a leave.
// Callers are verified: signup/left must come from the participant, decisions from the organizer or an admin.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildEventEmail, type EventEmailKind } from '../_shared/eventEmail.ts';
import { send } from '../_shared/mailer.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');
const KINDS: EventEmailKind[] = ['signup', 'accepted', 'rejected', 'left'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

const lang = (l: string | null | undefined) => (l === 'es' ? 'es' : 'ca');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { eventId, userId, kind } = (await req.json()) as { eventId: string; userId: string; kind: EventEmailKind };
    if (!eventId || !userId || !KINDS.includes(kind)) return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'unauthorized' }, 401);

    const { data: event } = await admin.from('events').select('id, title, created_by').eq('id', eventId).single();
    if (!event) return json({ error: 'not found' }, 404);
    const { data: row } = await admin
      .from('event_participants')
      .select('status')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .maybeSingle();

    const eventUrl = `${SITE_URL}/events/${eventId}`;
    const { data: person } = await admin.from('profiles').select('full_name, language').eq('id', userId).single();
    const personName = person?.full_name || (userId === caller.user.id ? (caller.user.email ?? '') : '');

    if (kind === 'signup' || kind === 'left') {
      if (userId !== caller.user.id) return json({ error: 'forbidden' }, 403);
      if (kind === 'signup' && row?.status !== 'pending') return json({ error: 'forbidden' }, 403);
      if (kind === 'left' && row) return json({ error: 'forbidden' }, 403);

      const { data: recipients } = event.created_by
        ? await admin.from('profiles').select('id, language').eq('id', event.created_by)
        : await admin.from('profiles').select('id, language').eq('role', 'admin');
      for (const r of recipients ?? []) {
        const { data: u } = await admin.auth.admin.getUserById(r.id);
        if (!u.user?.email) continue;
        const m = buildEventEmail(kind, lang(r.language), { eventTitle: event.title, eventUrl, personName });
        await send([u.user.email], m.subject, m.text, 'notify-event', m.html);
      }
      return json({ ok: true });
    }

    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', caller.user.id).single();
    const callerCanDecide = callerProfile?.role === 'admin' || event.created_by === caller.user.id;
    if (!callerCanDecide || row?.status !== kind) return json({ error: 'forbidden' }, 403);

    let whatsappUrl: string | null = null;
    if (kind === 'accepted') {
      const { data: links } = await admin.from('event_links').select('whatsapp_url').eq('event_id', eventId).maybeSingle();
      whatsappUrl = links?.whatsapp_url ?? null;
    }
    const { data: u } = await admin.auth.admin.getUserById(userId);
    if (u.user?.email) {
      const m = buildEventEmail(kind, lang(person?.language), { eventTitle: event.title, eventUrl, personName, whatsappUrl });
      await send([u.user.email], m.subject, m.text, 'notify-event', m.html);
    }
    return json({ ok: true });
  } catch (e) {
    console.error('[notify-event]', e);
    return json({ error: 'internal' }, 500);
  }
});
