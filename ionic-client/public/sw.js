const DEFAULT_NOTIFICATION_URL = "/ru/notifications";

function notificationUrl(value) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : DEFAULT_NOTIFICATION_URL;
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title = typeof payload.title === "string" ? payload.title : "Zayávka";
  const message = typeof payload.message === "string" ? payload.message : "";
  const url = notificationUrl(payload.url);

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, {
        body: message,
        icon: "/android-chrome-192x192.png",
        badge: "/favicon-120x120.png",
        data: { url },
      });

      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      windows.forEach((client) => {
        client.postMessage({ type: "notification-received" });
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = notificationUrl(event.notification.data?.url);
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        if ("navigate" in client) await client.navigate(target);
        return client.focus();
      }
      return self.clients.openWindow(target);
    })(),
  );
});
