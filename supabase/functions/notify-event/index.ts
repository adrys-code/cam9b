// Sends event participation emails and pushes. Invoked by the app after a sign-up, a decision, a leave
// or an answer to a meeting/club event (going / not_going).
// Callers are verified: signup/left/going/not_going must come from the participant, decisions from the
// organizer or an admin.
// event_notices limits each (event, person, kind) email, and "left" needs a leave recorded by leave_event.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildEventEmail, type EventEmailKind } from '../_shared/eventEmail.ts';
import { send } from '../_shared/mailer.ts';
import { noticeDecision } from '../_shared/noticeGate.ts';
import { ADMIN_RECIPIENT_COLUMNS, adminChannels } from '../_shared/adminNotices.ts';
import { pushToUser } from '../_shared/pushSender.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');
const KINDS: EventEmailKind[] = ['signup', 'accepted', 'rejected', 'left', 'going', 'not_going'];
/** Told to the organizer (or the admins), sent by the participant themself. */
const TO_ORGANIZER: EventEmailKind[] = ['signup', 'left', 'going', 'not_going'];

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

    // Claims the notice before sending: forbidden → 403, already sent recently → ok without an email.
    const claim = async (): Promise<Response | null> => {
      const { data: notice } = await admin
        .from('event_notices')
        .select('created_at, sent_at')
        .eq('event_id', eventId)
        .eq('user_id', userId)
        .eq('kind', kind)
        .maybeSingle();
      const decision = noticeDecision(kind, notice, new Date());
      if (decision === 'forbidden') return json({ error: 'forbidden' }, 403);
      if (decision === 'skip') return json({ ok: true, skipped: true });
      const { error } = await admin
        .from('event_notices')
        .upsert({ event_id: eventId, user_id: userId, kind, sent_at: new Date().toISOString() });
      return error ? json({ error: 'internal' }, 500) : null;
    };

    const eventPath = `/events/${eventId}`;
    const eventUrl = `${SITE_URL}${eventPath}`;
    const { data: person } = await admin.from('profiles').select('full_name, language').eq('id', userId).single();
    const personName = person?.full_name || (userId === caller.user.id ? (caller.user.email ?? '') : '');

    if (TO_ORGANIZER.includes(kind)) {
      if (userId !== caller.user.id) return json({ error: 'forbidden' }, 403);
      if (kind === 'signup' && row?.status !== 'pending') return json({ error: 'forbidden' }, 403);
      if (kind === 'left' && row) return json({ error: 'forbidden' }, 403);
      // The answer must still be the one notified (the pending notice proves it changed).
      if ((kind === 'going' || kind === 'not_going') && row?.status !== kind) return json({ error: 'forbidden' }, 403);
      const stop = await claim();
      if (stop) return stop;

      // The organiser always hears about their event; admins (no organiser) as they chose.
      const { data: recipients } = event.created_by
        ? await admin.from('profiles').select('id, language').eq('id', event.created_by)
        : await admin.from('profiles').select(ADMIN_RECIPIENT_COLUMNS).eq('role', 'admin');
      for (const r of recipients ?? []) {
        // Nobody is told about their own answer (an organizer answering their own meeting).
        if (r.id === userId) continue;
        const to = event.created_by ? { push: true, email: true } : adminChannels(r);
        const { data: u } = await admin.auth.admin.getUserById(r.id);
        const m = buildEventEmail(kind, lang(r.language), { eventTitle: event.title, eventUrl, personName });
        // Push and email at once: the push no longer waits for the slower SMTP send.
        await Promise.all([
          to.email && u.user?.email ? send([u.user.email], m.subject, m.text, 'notify-event', m.html) : null,
          to.push ? pushToUser(admin, r.id, m.subject, eventPath, 'notify-event') : null,
        ]);
      }
      return json({ ok: true });
    }

    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', caller.user.id).single();
    const callerCanDecide = callerProfile?.role === 'admin' || event.created_by === caller.user.id;
    if (!callerCanDecide || row?.status !== kind) return json({ error: 'forbidden' }, 403);
    const stop = await claim();
    if (stop) return stop;

    let whatsappUrl: string | null = null;
    if (kind === 'accepted') {
      const { data: links } = await admin.from('event_links').select('whatsapp_url').eq('event_id', eventId).maybeSingle();
      whatsappUrl = links?.whatsapp_url ?? null;
    }
    const { data: u } = await admin.auth.admin.getUserById(userId);
    const m = buildEventEmail(kind, lang(person?.language), { eventTitle: event.title, eventUrl, personName, whatsappUrl });
    await Promise.all([
      u.user?.email ? send([u.user.email], m.subject, m.text, 'notify-event', m.html) : null,
      pushToUser(admin, userId, m.subject, eventPath, 'notify-event'),
    ]);
    return json({ ok: true });
  } catch (e) {
    console.error('[notify-event]', e);
    return json({ error: 'internal' }, 500);
  }
});
