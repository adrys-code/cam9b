// Deno-only (reads env, talks to the database): excluded from the app's tsconfig, like mailer.ts.
// Pushes a notice to a user's devices next to the email the functions already send: the Android
// app through FCM, the installed web app (iPhone, Mac, desktop) through Web Push. Never throws and
// never changes the email path: without FCM_SERVICE_ACCOUNT / VAPID_* keys that half does nothing.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import { createFcmClient, parseServiceAccount, pushTextFromSubject } from './push.ts';
import { deliverToDevices } from './pushRouting.ts';
import { createWebPushClient, parseVapidKeys } from './webPush.ts';

const account = parseServiceAccount(Deno.env.get('FCM_SERVICE_ACCOUNT'));
// One client per isolate: the OAuth token is reused across calls until it expires.
const fcm = account ? createFcmClient(account, { fetch, subtle: crypto.subtle, now: () => Date.now() }) : null;
const vapid = parseVapidKeys(
  Deno.env.get('VAPID_PUBLIC_KEY'),
  Deno.env.get('VAPID_PRIVATE_KEY'),
  Deno.env.get('VAPID_SUBJECT'),
  Deno.env.get('SITE_URL') ?? 'https://cam9b.pages.dev',
);
const web = vapid ? createWebPushClient(vapid, { fetch, subtle: crypto.subtle, now: () => Date.now() }) : null;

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
  if (!fcm && !web) return;
  try {
    const { data: profile } = await admin.from('profiles').select('push_enabled').eq('id', userId).maybeSingle();
    if (!profile?.push_enabled) return;
    const { data: rows } = await admin.from('push_tokens').select('token, platform').eq('user_id', userId);
    if (!rows?.length) return;
    const stale = await deliverToDevices(rows as { token: string; platform: string }[], { ...text, url }, { fcm, web });
    if (stale.length) await admin.from('push_tokens').delete().in('token', stale);
  } catch (e) {
    console.error(`[${tag}] push failed`, e);
  }
}
