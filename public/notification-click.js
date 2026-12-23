// Runs inside the service worker (see importScripts in vite.config.ts).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const scope = self.registration.scope;
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Other own apps live on the same origin: only a Kilo window counts
      const open = windows.find((w) => w.url.startsWith(scope));
      return open ? open.focus() : self.clients.openWindow(scope);
    })()
  );
});
