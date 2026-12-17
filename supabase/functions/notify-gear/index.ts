// Emails the admins about gear reservations. Invoked by the app after a reservation ('reserved'),
// after a return ('returned') and after a return with an incident ('incident'). Only the reservation's owner may call it, and
// each notice goes out once: it is claimed with an update ... where notified_*_at is null.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildGearEmail } from '../_shared/gearEmail.ts';
import { gearNoticeDecision, type GearNoticeKind } from '../_shared/gearGate.ts';
import { send } from '../_shared/mailer.ts';
import { ADMIN_RECIPIENT_COLUMNS, adminChannels } from '../_shared/adminNotices.ts';
import { pushToUser } from '../_shared/pushSender.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');
const KINDS: GearNoticeKind[] = ['reserved', 'incident', 'returned'];
const COLUMN: Record<GearNoticeKind, string> = { reserved: 'notified_reserved_at', incident: 'notified_incident_at', returned: 'notified_returned_at' };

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
    const { reservationId, kind } = (await req.json()) as { reservationId: string; kind: GearNoticeKind };
    if (!reservationId || !KINDS.includes(kind)) return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'unauthorized' }, 401);

    const { data: res } = await admin
      .from('gear_reservations')
      .select('id, user_id, status, qty, pickup_date, return_date, incident, notified_reserved_at, notified_incident_at, notified_returned_at, gear_items(name)')
      .eq('id', reservationId)
      .maybeSingle();
    // A missing reservation is also 403, so ids of others' reservations reveal nothing.
    const decision = gearNoticeDecision(kind, res, caller.user.id);
    if (decision === 'forbidden') return json({ error: 'forbidden' }, 403);
    if (decision === 'skip' || !res) return json({ skipped: true });

    // Atomic claim: of two concurrent calls only one gets the row back.
    const column = COLUMN[kind];
    const { data: claimed, error } = await admin
      .from('gear_reservations')
      .update({ [column]: new Date().toISOString() })
      .eq('id', reservationId)
      .is(column, null)
      .select('id');
    if (error) return json({ error: 'internal' }, 500);
    if (!claimed?.length) return json({ skipped: true });

    const { data: person } = await admin.from('profiles').select('full_name').eq('id', res.user_id).single();
    const item = res.gear_items as unknown as { name: string } | { name: string }[] | null;
    const data = {
      siteUrl: SITE_URL,
      itemName: (Array.isArray(item) ? item[0]?.name : item?.name) ?? '',
      personName: person?.full_name || (caller.user.email ?? ''),
      // The caller is the reservation's owner (gearNoticeDecision).
      personEmail: caller.user.email ?? null,
      qty: res.qty,
      pickupDate: res.pickup_date,
      returnDate: res.return_date,
      incident: res.incident,
    };

    let sent = 0;
    const { data: admins } = await admin.from('profiles').select(ADMIN_RECIPIENT_COLUMNS).eq('role', 'admin');
    for (const a of admins ?? []) {
      const to = adminChannels(a);
      const { data: u } = await admin.auth.admin.getUserById(a.id);
      const m = buildGearEmail(kind, lang(a.language), data);
      // Push and email at once: the push no longer waits for the slower SMTP send.
      await Promise.all([
        to.email && u.user?.email ? send([u.user.email], m.subject, m.text, 'notify-gear', m.html).then(() => sent++) : null,
        to.push ? pushToUser(admin, a.id, m.subject, '/admin/material', 'notify-gear') : null,
      ]);
    }
    return json({ sent });
  } catch (e) {
    console.error('[notify-gear]', e);
    return json({ error: 'internal' }, 500);
  }
});
