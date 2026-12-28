/* SAPADAI Service Worker Push & Notification Click Handler */
self.addEventListener('push', function (event) {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch (e) {
    data = { title: 'Notifikasi SAPADAI', body: event.data.text() };
  }
  const title = data.title || 'Notifikasi SAPADAI';
  const options = {
    body: data.body || '',
    icon: './pwa-192x192.png',
    badge: './pwa-192x192.png',
    tag: data.id || 'sapadai-push',
    renotify: true,
    data: {
      menuKey: data.targetMenu || 'dashboard',
      notificationId: data.id || '',
      url: data.url || './',
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const payload = (event.notification && event.notification.data) || {};
  const menuKey = payload.menuKey || 'dashboard';
  const notificationId = payload.notificationId || '';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if ('focus' in client) {
            client.focus();
            client.postMessage({
              type: 'SAPADAI_PUSH_NAVIGATE',
              menuKey: menuKey,
              notificationId: notificationId,
            });
            return;
          }
        }
        if (self.clients.openWindow) {
          const targetUrl = './' + (menuKey ? '?menu=' + encodeURIComponent(menuKey) : '');
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
