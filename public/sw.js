// Service Worker của XuVi Hub: nhận Web Push Notification và mở đúng tab/mục khi nhấn thông báo.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let duLieu = {};
  if (event.data) {
    try {
      duLieu = event.data.json();
    } catch {
      duLieu = { body: event.data.text() };
    }
  }

  const title =
    typeof duLieu.title === 'string' && duLieu.title.trim() ? duLieu.title.trim() : 'XuVi Hub';
  const body = typeof duLieu.body === 'string' ? duLieu.body : '';
  const icon =
    typeof duLieu.icon === 'string' && duLieu.icon.startsWith('/') && !duLieu.icon.startsWith('//')
      ? duLieu.icon
      : '/icon-192.png';
  const tag = typeof duLieu.tag === 'string' && duLieu.tag.trim() ? duLieu.tag.trim() : undefined;
  const rawUrl = typeof duLieu.url === 'string' ? duLieu.url.trim() : '/';
  const url = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';

  const tuyChon = {
    body,
    icon,
    badge: '/icon-192.png',
    data: { url },
  };
  if (tag) {
    tuyChon.tag = tag;
    tuyChon.renotify = true;
  }

  event.waitUntil(self.registration.showNotification(title, tuyChon));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url.trim()
      : '/';
  const duongDanAnToan = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';
  const targetUrl = new URL(duongDanAnToan, self.location.origin);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((danhSach) => {
      for (const client of danhSach) {
        if (new URL(client.url).origin === self.location.origin) {
          client.postMessage({
            type: 'xuvihub-mo-dich',
            url: `${targetUrl.pathname}${targetUrl.search}`,
          });
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl.href);
    })
  );
});
