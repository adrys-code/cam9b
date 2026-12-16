// CAM 9B service worker: shows the Web Push notices the Edge Functions send
// (supabase/functions/_shared/webPush.ts, payload { title, body, url }) and opens their route when
// tapped. No caching: the site is always loaded from the network.
const internal = (url) => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let notice = {};
  try {
    notice = event.data ? event.data.json() : {};
  } catch {
    notice = { body: event.data ? event.data.text() : '' };
  }
  const url = internal(notice.url) ? notice.url : '/';
  // iOS revokes the subscription if a push shows nothing, so always show a notice.
  event.waitUntil(
    self.registration.showNotification(notice.title || 'CAM 9B', {
      body: notice.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = internal(event.notification.data && event.notification.data.url) ? event.notification.data.url : '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        // The app navigates itself (PushNotifications.web.tsx) without reloading.
        open.postMessage({ type: 'open', url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
