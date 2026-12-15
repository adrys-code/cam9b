// Reminds members to return overdue gear. Called daily by .github/workflows/keepalive.yml.
// Deployed with --no-verify-jwt (no secret needed to call it): it can only ever email each member
// about their own reservations that are really overdue (Madrid date), and at most once every 20 h
// per reservation (last_reminded_at, claimed atomically), so calling it repeatedly sends nothing more.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildGearEmail } from '../_shared/gearEmail.ts';
import { madridToday, reminderCutoff } from '../_shared/gearGate.ts';
import { send } from '../_shared/mailer.ts';
import { pushToUser } from '../_shared/pushSender.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const lang = (l: string | null | undefined) => (l === 'es' ? 'es' : 'ca');

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const now = new Date();
    const today = madridToday(now);
    const cutoff = reminderCutoff(now);
    const due = `last_reminded_at.is.null,last_reminded_at.lt.${cutoff}`;

    const { data: rows, error } = await admin
      .from('gear_reservations')
      .select('id, user_id, qty, pickup_date, return_date, gear_items(name)')
      .in('status', ['reserved', 'picked_up'])
      .lt('return_date', today)
      .or(due);
    if (error) {
      console.error('[gear-overdue]', error);
      return json({ error: 'internal' }, 500);
    }

    let sent = 0;
    for (const r of rows ?? []) {
      try {
        // Claim before sending, with the same conditions: a concurrent run gets no row back.
        const { data: claimed } = await admin
          .from('gear_reservations')
          .update({ last_reminded_at: now.toISOString() })
          .eq('id', r.id)
          .in('status', ['reserved', 'picked_up'])
          .lt('return_date', today)
          .or(due)
          .select('id');
        if (!claimed?.length) continue;

        const { data: u } = await admin.auth.admin.getUserById(r.user_id);
        const { data: person } = await admin.from('profiles').select('full_name, language').eq('id', r.user_id).single();
        const item = r.gear_items as unknown as { name: string } | { name: string }[] | null;
        const m = buildGearEmail('overdue', lang(person?.language), {
          siteUrl: SITE_URL,
          itemName: (Array.isArray(item) ? item[0]?.name : item?.name) ?? '',
          personName: person?.full_name || (u.user?.email ?? ''),
          qty: r.qty,
          pickupDate: r.pickup_date,
          returnDate: r.return_date,
        });
        await Promise.all([
          u.user?.email ? send([u.user.email], m.subject, m.text, 'gear-overdue', m.html).then(() => sent++) : null,
          pushToUser(admin, r.user_id, m.subject, '/material', 'gear-overdue'),
        ]);
      } catch (e) {
        console.error('[gear-overdue]', r.id, e);
      }
    }
    return json({ sent });
  } catch (e) {
    console.error('[gear-overdue]', e);
    return json({ error: 'internal' }, 500);
  }
});
