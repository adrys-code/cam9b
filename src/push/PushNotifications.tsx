import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { registerForPush, savePushToken, urlFromResponse } from './registration';

type OS = typeof Platform.OS;

function open(response: Notifications.NotificationResponse | null | undefined) {
  const url = urlFromResponse(response);
  if (url) router.push(url as Href);
}

/**
 * Push notifications on Android: registers the device once signed in, shows notices while the app
 * is open and opens the notice's route when tapped. Renders nothing; does nothing on the web.
 * Mounted in the root layout, inside AuthProvider and after the navigator.
 */
export function PushNotifications({ os = Platform.OS }: { os?: OS }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const native = os === 'android';

  useEffect(() => {
    if (!native || !userId) return;
    registerForPush(os).catch(() => undefined);
    // FCM may rotate the token: keep the stored one current.
    const rotate = Notifications.addPushTokenListener((t) => {
      if (typeof t.data === 'string') savePushToken(t.data, os).catch(() => undefined);
    });
    return () => rotate.remove();
  }, [native, os, userId]);

  useEffect(() => {
    if (!native) return;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    // The tap that launched the app (cold start), then taps while it runs.
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      Notifications.clearLastNotificationResponse();
      open(last);
    }
    const tap = Notifications.addNotificationResponseReceivedListener(open);
    return () => tap.remove();
  }, [native]);

  return null;
}
