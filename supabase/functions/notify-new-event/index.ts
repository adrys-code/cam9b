// Announces a new outing, club event or meeting by push (no email). Invoked by the app right after
// createEvent. Only the creator or an admin may call it, only for an event that has not started,
// and each event goes out once: it is claimed with update ... where announced_at is null.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import {
  announceDecision,
  announceRecipients,
  chunk,
  newEventPushText,
  type AnnounceEvent,
  type AnnounceProfile,
} from '../_shared/newEventPush.ts';
import { pushNoticeToUser } from '../_shared/pushSender.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

const lang = (l: string | null | undefined) => (l === 'es' ? 'es' : 'ca');
/** Pushes at once per group: the club is small, but never thousands of requests in flight. */
const BATCH = 20;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { eventId } = (await req.json()) as { eventId: string };
    if (!eventId) return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'unauthorized' }, 401);

    const { data: event } = await admin
      .from('events')
      .select('id, title, type, is_public, created_by, starts_at, announced_at')
      .eq('id', eventId)
      .maybeSingle();
    if (!event) return json({ error: 'not found' }, 404);

    const { data: callerProfile } = await admin.from('profiles').select('role').eq('id', caller.user.id).maybeSingle();
    const now = new Date();
    const decision = announceDecision(event as AnnounceEvent, caller.user.id, callerProfile?.role === 'admin', now);
    if (decision === 'forbidden') return json({ error: 'forbidden' }, 403);
    if (decision === 'skip') return json({ skipped: true });

    // Atomic claim: of two concurrent calls only one gets the row back. Checked again against the
    // start so an event moved into the past in between is not announced.
    const { data: claimed, error } = await admin
      .from('events')
      .update({ announced_at: now.toISOString() })
      .eq('id', eventId)
      .is('announced_at', null)
      .gt('starts_at', now.toISOString())
      .select('id');
    if (error) return json({ error: 'internal' }, 500);
    if (!claimed?.length) return json({ skipped: true });

    // Only people with push on (pushNoticeToUser checks again and skips those without devices).
    const { data: profiles } = await admin.from('profiles').select('id, role, language, push_enabled').eq('push_enabled', true);
    const recipients = announceRecipients(event as AnnounceEvent, (profiles ?? []) as AnnounceProfile[]);
    // Named after whoever created it (an admin may announce someone else's event).
    const { data: creator } = event.created_by
      ? await admin.from('profiles').select('full_name').eq('id', event.created_by).maybeSingle()
      : { data: null };
    const url = `/events/${eventId}`;
    for (const group of chunk(recipients, BATCH)) {
      await Promise.all(
        group.map((r) =>
          pushNoticeToUser(
            admin,
            r.id,
            newEventPushText(event.type, lang(r.language), { title: event.title, startsAt: event.starts_at, creatorName: creator?.full_name }, now),
            url,
            'notify-new-event',
          ),
        ),
      );
    }
    return json({ ok: true, recipients: recipients.length });
  } catch (e) {
    console.error('[notify-new-event]', e);
    return json({ error: 'internal' }, 500);
  }
});
