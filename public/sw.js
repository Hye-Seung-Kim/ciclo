// Ciclo service worker: only for system notifications (Android Chrome and installed iOS web apps need one).
// No offline caching, so a new deploy is always picked up.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const to = (e.notification.data && e.notification.data.to) || "/today";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => "focus" in c);
      if (open) return open.focus().then((c) => c && "navigate" in c ? c.navigate(to) : c);
      return self.clients.openWindow(to);
    }),
  );
});
