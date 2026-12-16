// Web: Web Push through the service worker (see webPush.ts). Same API as registration.ts, so the
// web bundle never loads expo-notifications. Subscribing needs a tap (WebPushPanel in the profile);
// here only the silent parts: store the existing subscription after login, remove it on sign-out.
import { supabase } from '@/lib/supabase';

import { browserEnv, currentWebToken, resyncWebPush } from './webPush';

export const ANDROID_CHANNEL_ID = 'default';

let savedToken: string | null = null;

export const currentPushToken = (): string | null => savedToken;

export async function savePushToken(token: string): Promise<boolean> {
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: 'web' });
  if (error) return false;
  savedToken = token;
  return true;
}

/** After login: if this browser already subscribed, store it for the signed-in account. Never prompts. */
export async function registerForPush(): Promise<string | null> {
  return resyncWebPush(browserEnv(savePushToken));
}

/** Removes this browser's subscription from the account (before signOut: the RPC needs the session). */
export async function unregisterPush(): Promise<void> {
  const token = savedToken ?? (await currentWebToken(browserEnv(savePushToken)));
  savedToken = null;
  if (!token) return;
  try {
    await supabase.rpc('unregister_push_token', { p_token: token });
  } catch {
    // Best effort: a dead subscription is removed by the sender later.
  }
}

/** Only app paths ("/events/<id>"): a payload can never send the user to another site. */
export const isInternalPath = (url: string): boolean => url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');
export const urlFromResponse = (): string | null => null;
