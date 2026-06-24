// Push notification service worker for SRK Collection
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'SRK Collection', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'SRK Collection';
  const options = {
    body: data.body || '',
    icon: data.icon || '/favicon.ico',
    image: data.image || undefined,
    badge: data.badge || '/favicon.ico',
    data: { url: data.url || '/' },
    tag: data.tag || 'srk-push',
    requireInteraction: !!data.requireInteraction,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if ('focus' in c) {
          c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
