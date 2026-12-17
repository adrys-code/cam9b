// Botiga notices after an admin moves orders forward in Admin › Botiga: «Ja pots recollir la
// comanda» (ready) and «Comanda recollida» (picked_up), to each buyer, once per order. Invoked by
// the app with { orderIds, kind } right after shop_set_status(); only admins may call it, and an
// order is told only when it really is in that state (and has not been told yet).
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { notifyShopStatus } from '../_shared/shopNotices.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { orderIds, kind } = (await req.json()) as { orderIds?: unknown; kind?: string };
    const ids = Array.isArray(orderIds) ? orderIds.filter((x): x is string => typeof x === 'string' && UUID.test(x)) : [];
    if (ids.length === 0 || ids.length > 200 || (kind !== 'ready' && kind !== 'picked_up')) return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'unauthorized' }, 401);
    const { data: profile } = await admin.from('profiles').select('role').eq('id', caller.user.id).single();
    if (profile?.role !== 'admin') return json({ error: 'forbidden' }, 403);

    let sent = 0;
    for (const id of ids) {
      try {
        if (await notifyShopStatus(admin, id, kind)) sent++;
      } catch (e) {
        console.error('[notify-shop]', id, e);
      }
    }
    return json({ ok: true, sent });
  } catch (e) {
    console.error('[notify-shop]', e);
    return json({ error: 'internal' }, 500);
  }
});
