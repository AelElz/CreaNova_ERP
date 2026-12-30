/* CreaNova Hub: shows notifications while the hub is closed. It stores nothing and never touches page loads. */

self.addEventListener('install', () => self.skipWaiting());

/** The hub is on screen, where it shows its own message. Safari does not allow staying silent, so there it never counts. */
async function inFront() {
  if (!/Chrome\/|Firefox\//.test(self.navigator.userAgent)) return false;
  return (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).some((w) => w.focused);
}

self.addEventListener('push', (event) => {
  let n = {};
  try { n = event.data.json(); } catch { /* still show something: browsers require it */ }
  const link = typeof n.link === 'string' ? n.link : '/';
  event.waitUntil(Promise.all([
    inFront().then((yes) => yes || self.registration.showNotification(n.title || 'CreaNova Hub', {
      icon: '/icons/icon-192.png',
      tag: link.split('?')[0], // a second message in the same chat replaces the first instead of piling up
      renotify: true,
      vibrate: [200, 100, 200],
      data: { link },
    })),
    self.navigator.setAppBadge && n.unread ? self.navigator.setAppBadge(n.unread).catch(() => undefined) : undefined,
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link ?? '/', self.location.origin);
  const link = url.origin === self.location.origin ? url.pathname + url.search + url.hash : '/';
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find((w) => w.focused) ?? windows[0];
    if (!open) return self.clients.openWindow(link);
    await open.focus();
    open.postMessage({ type: 'open-link', link }); // the app moves there without reloading
  })());
});
