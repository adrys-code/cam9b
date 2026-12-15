// Android push notifications (FCM, no Expo push service). After login the device's native FCM
// token is saved with the register_push_token RPC; on logout it is removed again. The Edge
// Functions push to these tokens the same notices they email. Web: nothing (no web push).
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/** Must match the channel_id the Edge Functions send (supabase/functions/_shared/push.ts). */
export const ANDROID_CHANNEL_ID = 'default';

type OS = typeof Platform.OS;

// The token saved for this device in this session, removed on logout.
let savedToken: string | null = null;

export function currentPushToken(): string | null {
  return savedToken;
}

export async function savePushToken(token: string, platform: OS = 'android'): Promise<boolean> {
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: platform });
  if (error) return false;
  savedToken = token;
  return true;
}

/** Asks permission and saves this device's FCM token. Never throws; null when there is no token. */
export async function registerForPush(os: OS = Platform.OS): Promise<string | null> {
  if (os !== 'android') return null;
  try {
    // The channel first: Android 13+ only shows the permission prompt once a channel exists.
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'CAM 9B',
      importance: AndroidImportance.HIGH,
    });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;
    // Throws when the APK was built without google-services.json (Firebase not initialised).
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data !== 'string' || !data) return null;
    return (await savePushToken(data, os)) ? data : null;
  } catch {
    return null;
  }
}

/** Removes this device's token (call before signing out: the RPC needs the session). Never throws. */
export async function unregisterPush(): Promise<void> {
  const token = savedToken;
  savedToken = null;
  if (!token) return;
  try {
    await supabase.rpc('unregister_push_token', { p_token: token });
  } catch {
    // Offline: the server drops the token when FCM reports it, or the next login on this device claims it.
  }
}

/** Only app paths ("/events/<id>"): a payload can never send the user to another site. */
export function isInternalPath(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');
}

/** The route a tapped notification points to (its data.url), or null. */
export function urlFromResponse(response: Notifications.NotificationResponse | null | undefined): string | null {
  const request = response?.notification?.request;
  const data = request?.content?.data as Record<string, unknown> | null | undefined;
  // FCM messages also carry their raw data on the trigger (e.g. a tap that launched the app).
  const remote = (request?.trigger as { remoteMessage?: { data?: Record<string, unknown> } } | null | undefined)?.remoteMessage?.data;
  const url = data?.url ?? remote?.url;
  return typeof url === 'string' && isInternalPath(url) ? url : null;
}
