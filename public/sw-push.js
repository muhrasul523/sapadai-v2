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
  event.waitUntil(
    self.registration.showNotification(title, options).then(function () {
      if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
        return self.registration
          .getNotifications()
          .then(function (list) {
            return self.navigator.setAppBadge(Math.max(1, list.length));
          })
          .catch(function () {});
      }
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const payload = (event.notification && event.notification.data) || {};
  const menuKey = payload.menuKey || 'dashboard';
  const notificationId = payload.notificationId || '';

  event.waitUntil(
    Promise.all([
      self.registration
        .getNotifications()
        .then(function (list) {
          if (self.navigator) {
            if (list.length === 0 && typeof self.navigator.clearAppBadge === 'function') {
              return self.navigator.clearAppBadge();
            }
            if (list.length > 0 && typeof self.navigator.setAppBadge === 'function') {
              return self.navigator.setAppBadge(list.length);
            }
          }
        })
        .catch(function () {}),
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
            const qs = [];
            if (menuKey) qs.push('menu=' + encodeURIComponent(menuKey));
            if (notificationId) qs.push('notifId=' + encodeURIComponent(notificationId));
            const targetUrl = './' + (qs.length > 0 ? '?' + qs.join('&') : '');
            return self.clients.openWindow(targetUrl);
          }
        }),
    ])
  );
});
