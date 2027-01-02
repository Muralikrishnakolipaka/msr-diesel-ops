// Shows a plain page when there is no connection. It never stores a signed-in page or any company data
// (docs/adr/0013-installable-app-and-remembered-sign-in.md). Change VERSION when a file below changes.
const VERSION = "offline-2";
const FILES = ["/offline.html", "/offline.css", "/images/app-icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/offline.html")) ?? Response.error()));
    return;
  }
  const url = new URL(request.url);
  if (url.origin === self.location.origin && FILES.includes(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.match(url.pathname)) ?? Response.error()));
  }
});

// Payment alerts (docs/adr/0014-payment-push-alerts.md). Browsers withdraw the permission from a worker that
// receives a message and shows nothing, so an unreadable one still gives a general alert.
self.addEventListener("push", (event) => {
  let alert = {};
  try {
    alert = event.data?.json() ?? {};
  } catch {
    // Falls through to the general wording.
  }
  event.waitUntil(
    self.registration.showNotification(alert.title ?? "Payments", {
      body: alert.body ?? "Open the app to see what is new.",
      tag: alert.tag ?? "payments",
      renotify: true,
      icon: "/images/app-icon-192.png",
      data: { url: alert.url ?? "/payments" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/payments", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Never steer a window that is on another page: a half-typed payment there would be lost.
      const open = windows.find((each) => each.url === url.href);
      return open ? open.focus() : self.clients.openWindow(url.href);
    })(),
  );
});
