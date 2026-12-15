// Deno-only (reads env, talks to the database): excluded from the app's tsconfig, like mailer.ts.
// Pushes a notice to a user's Android devices next to the email the functions already send.
// Never throws and never changes the email path: without FCM_SERVICE_ACCOUNT it does nothing.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import { createFcmClient, parseServiceAccount, pushTextFromSubject } from './push.ts';

const account = parseServiceAccount(Deno.env.get('FCM_SERVICE_ACCOUNT'));
// One client per isolate: the OAuth token is reused across calls until it expires.
const fcm = account ? createFcmClient(account, { fetch, subtle: crypto.subtle, now: () => Date.now() }) : null;

/**
 * Pushes the email's subject (in the recipient's language, as the email) to every device of
 * `userId`, unless they turned push off (profiles.push_enabled). `url` is the app route to open.
 */
export async function pushToUser(admin: SupabaseClient, userId: string, subject: string, url: string, tag = 'push') {
  await pushNoticeToUser(admin, userId, pushTextFromSubject(subject), url, tag);
}

/** Like pushToUser, for a notice with its own title and body (no email behind it). */
export async function pushNoticeToUser(
  admin: SupabaseClient,
  userId: string,
  text: { title: string; body: string },
  url: string,
  tag = 'push',
) {
  if (!fcm) return;
  try {
    const { data: profile } = await admin.from('profiles').select('push_enabled').eq('id', userId).maybeSingle();
    if (!profile?.push_enabled) return;
    const { data: rows } = await admin.from('push_tokens').select('token').eq('user_id', userId);
    const tokens = (rows ?? []).map((r: { token: string }) => r.token);
    if (!tokens.length) return;
    const { stale } = await fcm.send(tokens, { ...text, url });
    if (stale.length) await admin.from('push_tokens').delete().in('token', stale);
  } catch (e) {
    console.error(`[${tag}] push failed`, e);
  }
}
