// Bulk sign-up from /admin/members: an admin sends a CSV (email, nom, rol; optional telefon,
// idioma, federat, llicència, caducitat). The fee is not touched: it is ticked later in Quotes.
// { csv, dryRun: true } only says which lines are new, already have an account, or are invalid
// (the preview). Without dryRun each new line becomes an account with its role, phone and
// language, and gets a welcome email with a link to choose a password; one email at a time.
// Only admins may call it (checked here against profiles.role): it uses the service role key.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { buildInviteEmail, inviteLink } from '../_shared/inviteEmail.ts';
import { send } from '../_shared/mailer.ts';
import { parseUserCsv, planImport, type ImportResult } from '../_shared/userImport.ts';

const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:8081').replace(/\/$/, '');

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const { csv, dryRun } = (await req.json()) as { csv?: string; dryRun?: boolean };
    if (typeof csv !== 'string') return json({ error: 'bad request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller.user) return json({ error: 'unauthorized' }, 401);
    const { data: me } = await admin.from('profiles').select('role').eq('id', caller.user.id).maybeSingle();
    if (me?.role !== 'admin') return json({ error: 'forbidden' }, 403);

    const parsed = parseUserCsv(csv);
    if (parsed.headerError) return json({ headerError: parsed.headerError, results: [] });

    // Every account's email (the club is small: a few pages at most).
    const existing = new Set<string>();
    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return json({ error: 'internal' }, 500);
      for (const u of data.users) if (u.email) existing.add(u.email.toLowerCase());
      if (data.users.length < 1000) break;
    }

    const plan = planImport(parsed.lines, existing);
    if (dryRun) return json({ results: plan });

    const rows = new Map(parsed.lines.filter((l) => l.row).map((l) => [l.line, l.row!]));
    const results: (ImportResult & { emailSent?: boolean })[] = [];
    for (const r of plan) {
      const row = rows.get(r.line);
      if (r.status !== 'new' || !row) {
        results.push(r);
        continue;
      }
      // Creates the (unconfirmed) account and its invite token, without Supabase sending anything:
      // the club sends its own email. The profile is created by handle_new_user (role 'user').
      const { data: link, error } = await admin.auth.admin.generateLink({
        type: 'invite',
        email: row.email,
        options: { data: { full_name: row.fullName, language: row.language }, redirectTo: `${SITE_URL}/auth/callback` },
      });
      if (error || !link.user) {
        console.error('[admin-import-users] create', row.line, error?.message);
        results.push({ ...r, status: 'error' });
        continue;
      }
      const { error: profileError } = await admin
        .from('profiles')
        .update({
          role: row.role,
          phone: row.phone,
          language: row.language,
          full_name: row.fullName,
          is_federated: row.isFederated,
          licence_number: row.licenceNumber,
          licence_expires_on: row.licenceExpiresOn,
        })
        .eq('id', link.user.id);
      if (profileError) console.error('[admin-import-users] profile', row.line, profileError.message);
      let emailSent = false;
      try {
        const m = buildInviteEmail(row.language, { name: row.fullName, role: row.role, link: inviteLink(SITE_URL, link.properties.hashed_token) });
        await send([row.email], m.subject, m.text, 'admin-import-users', m.html);
        emailSent = true;
      } catch (e) {
        console.error('[admin-import-users] email', row.line, e);
      }
      results.push({ ...r, status: profileError ? 'error' : 'created', emailSent });
    }
    return json({ results });
  } catch (e) {
    console.error('[admin-import-users]', e);
    return json({ error: 'internal' }, 500);
  }
});
