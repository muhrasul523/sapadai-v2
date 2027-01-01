/* SAPADAI Service Worker Push, Periodic Check & Notification Click Handler */
const SAPADAI_PUSH_META_CACHE = 'sapadai-push-meta-v1';
const SAPADAI_PUSH_META_KEY = '/__sapadai_push_meta__';
const SAPADAI_PUSH_SEEN_KEY = '/__sapadai_push_seen__';

function resolveSwAssetUrl(relPath) {
  try {
    return new URL(relPath, self.location.href).href;
  } catch (e) {
    return relPath;
  }
}

function buildSapadaiNotificationOptions(data) {
  const iconUrl = resolveSwAssetUrl('./notif-icon.png');
  const badgeUrl = resolveSwAssetUrl('./notif-badge.png');
  const tag = (data && (data.tag || (data.id ? 'sapadai-push-' + data.id : ''))) || 'sapadai-push';
  return {
    body: String((data && data.body) || ''),
    icon: iconUrl,
    badge: badgeUrl,
    tag: tag,
    renotify: true,
    silent: false,
    vibrate: [180, 80, 180],
    timestamp: Date.now(),
    data: {
      menuKey: (data && (data.targetMenu || data.menuKey)) || 'dashboard',
      notificationId: (data && (data.id || data.notificationId)) || '',
      url: (data && data.url) || './',
    },
  };
}

function syncSwBadgeFromNotifications() {
  if (!self.navigator || typeof self.navigator.setAppBadge !== 'function') {
    return Promise.resolve();
  }
  return self.registration
    .getNotifications()
    .then(function (list) {
      if (list.length > 0) {
        return self.navigator.setAppBadge(list.length);
      }
      if (typeof self.navigator.clearAppBadge === 'function') {
        return self.navigator.clearAppBadge();
      }
    })
    .catch(function () {});
}

self.addEventListener('push', function (event) {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch (e) {
    data = { title: 'Notifikasi SAPADAI', body: event.data.text() };
  }
  const title = data.title || 'Notifikasi SAPADAI';
  const options = buildSapadaiNotificationOptions(data);
  event.waitUntil(
    self.registration.showNotification(title, options).then(syncSwBadgeFromNotifications)
  );
});

self.addEventListener('message', function (event) {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'SAPADAI_SHOW_NOTIFICATION') {
    const title = msg.title || 'Notifikasi SAPADAI';
    const options = buildSapadaiNotificationOptions(msg);
    event.waitUntil(
      self.registration.showNotification(title, options).then(syncSwBadgeFromNotifications)
    );
    return;
  }

  if (msg.type === 'SAPADAI_SYNC_PUSH_META') {
    event.waitUntil(
      caches
        .open(SAPADAI_PUSH_META_CACHE)
        .then(function (cache) {
          const payload = {
            gasUrl: String(msg.gasUrl || '').trim(),
            userId: String(msg.userId || '').trim().toUpperCase(),
            updatedAt: Date.now(),
          };
          return cache.put(
            SAPADAI_PUSH_META_KEY,
            new Response(JSON.stringify(payload), {
              headers: { 'Content-Type': 'application/json' },
            })
          );
        })
        .catch(function () {})
    );
    return;
  }

  if (msg.type === 'SAPADAI_CLEAR_PUSH_META') {
    event.waitUntil(
      caches
        .open(SAPADAI_PUSH_META_CACHE)
        .then(function (cache) {
          return cache.delete(SAPADAI_PUSH_META_KEY);
        })
        .catch(function () {})
    );
  }
});

// Background periodic check (Chrome Android PWA when installed & permitted)
self.addEventListener('periodicsync', function (event) {
  if (event.tag !== 'sapadai-push-check') return;
  event.waitUntil(
    (async function () {
      try {
        const cache = await caches.open(SAPADAI_PUSH_META_CACHE);
        const metaRes = await cache.match(SAPADAI_PUSH_META_KEY);
        if (!metaRes) return;
        const meta = await metaRes.json();
        if (!meta || !meta.gasUrl || !meta.userId) return;

        const resp = await fetch(meta.gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'getMyPushNotifications', userId: meta.userId }),
        });
        if (!resp.ok) return;
        const json = await resp.json();
        if (!json || !json.ok || !Array.isArray(json.items)) return;

        let seenIds = [];
        try {
          const seenRes = await cache.match(SAPADAI_PUSH_SEEN_KEY);
          if (seenRes) {
            const parsed = await seenRes.json();
            if (Array.isArray(parsed)) seenIds = parsed;
          }
        } catch (e) {
          seenIds = [];
        }
        const seenSet = new Set(seenIds);
        const unreadFresh = json.items.filter(function (it) {
          return it && it.id && !it.isRead && !seenSet.has(it.id);
        });
        if (unreadFresh.length === 0) return;

        for (let i = 0; i < Math.min(3, unreadFresh.length); i++) {
          const it = unreadFresh[i];
          seenSet.add(it.id);
          await self.registration.showNotification(
            it.title || 'Notifikasi SAPADAI',
            buildSapadaiNotificationOptions({
              id: it.id,
              body: it.body || '',
              targetMenu: it.targetMenu || 'dashboard',
            })
          );
        }

        await cache.put(
          SAPADAI_PUSH_SEEN_KEY,
          new Response(JSON.stringify(Array.from(seenSet).slice(-120)), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
        await syncSwBadgeFromNotifications();
      } catch (e) {
        // ignore network/offline errors during background sync
      }
    })()
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const payload = (event.notification && event.notification.data) || {};
  const menuKey = payload.menuKey || 'dashboard';
  const notificationId = payload.notificationId || '';

  event.waitUntil(
    Promise.all([
      syncSwBadgeFromNotifications(),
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
            const targetUrl = resolveSwAssetUrl('./' + (qs.length > 0 ? '?' + qs.join('&') : ''));
            return self.clients.openWindow(targetUrl);
          }
        }),
    ])
  );
});
