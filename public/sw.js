// ─────────────────────────────────────────────────────────────────────────────
// Service Worker — the reason push works when the browser/tab is closed.
//
// A Service Worker is a script the browser keeps registered with the OS, SEPARATE
// from any open page. When our server sends a push message, the browser vendor's
// push service (Google/Mozilla/Apple) wakes this worker up and fires a 'push'
// event here — even if the site isn't open and the browser window is closed.
// Nothing on a page (no setTimeout, no open tab) is involved.
// ─────────────────────────────────────────────────────────────────────────────

// Activate immediately on install/update instead of waiting for old tabs to close.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// The 'push' event fires when a push message arrives from our server (via the
// vendor push service). This is what runs while the browser is closed.
self.addEventListener("push", (event) => {
  // Our server sends a JSON payload; fall back to defaults if it's missing/invalid.
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    data = { title: "Notification", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Web Push Demo";
  const options = {
    body: data.body || "You have a new notification.",
    icon: data.icon || "/icon.svg",
    badge: data.badge || "/icon.svg",
    // 'tag' collapses repeated notifications; timestamp shows when it arrived.
    tag: data.tag || "web-push-demo",
    timestamp: data.timestamp || Date.now(),
    data: { url: data.url || "/" },
  };

  // waitUntil keeps the worker alive until the notification is shown.
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      // Optionally tell any open page the time we received a push (for the UI).
      notifyClients(options.timestamp),
    ])
  );
});

// Focus an existing tab (or open a new one) when the user clicks the notification.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      })
  );
});

// Best-effort: post a message to any open page so it can show "last received" time.
async function notifyClients(timestamp) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of clients) {
    client.postMessage({ type: "push-received", timestamp });
  }
}
