import { router, type Href } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { isInternalPath, registerForPush } from './registration';

/**
 * Web: once signed in, stores this browser's push subscription (if it has one) for the account, and
 * opens the route of a notice tapped while the app is open (the service worker posts it here).
 */
export function PushNotifications(_props: { os?: string }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (!userId) return;
    registerForPush().catch(() => undefined);
  }, [userId]);

  useEffect(() => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    if (!sw) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: unknown } | null;
      if (data?.type === 'open' && typeof data.url === 'string' && isInternalPath(data.url)) router.push(data.url as Href);
    };
    sw.addEventListener('message', onMessage);
    return () => sw.removeEventListener('message', onMessage);
  }, []);

  return null;
}
