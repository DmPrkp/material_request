import NotificationModel from "@/models/NotificationModel";

export type PushStatus =
  "unsupported" | "install" | "denied" | "disabled" | "enabled";

export function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const result = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index++) {
    result[index] = raw.charCodeAt(index);
  }
  return result;
}

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isInstalledPwa(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function registerPushServiceWorker() {
  if (!("serviceWorker" in navigator)) return undefined;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function getPushStatus(): Promise<PushStatus> {
  if (isIos() && !isInstalledPwa()) return "install";
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";

  const registration = await registerPushServiceWorker();
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? "enabled" : "disabled";
}

export async function enablePushNotifications(
  locale: "ru" | "en",
): Promise<PushStatus> {
  const currentStatus = await getPushStatus();
  if (["install", "unsupported", "denied"].includes(currentStatus)) {
    return currentStatus;
  }

  if (Notification.permission !== "granted") {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return "denied";
  }

  const registration = await registerPushServiceWorker();
  if (!registration) return "unsupported";

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const applicationServerKey = await NotificationModel.publicKey();
    if (!applicationServerKey)
      throw new Error("VAPID public key is unavailable");
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(applicationServerKey),
    });
  }

  await NotificationModel.subscribe(subscription, locale);
  return "enabled";
}

/** Существующая подписка привязывается к вошедшему аккаунту без нового системного запроса. */
export async function syncPushSubscription(locale: "ru" | "en"): Promise<void> {
  if (!isSupported() || Notification.permission !== "granted") return;
  const registration = await registerPushServiceWorker();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) await NotificationModel.subscribe(subscription, locale);
}

export async function disablePushNotifications(): Promise<void> {
  const registration = await registerPushServiceWorker();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  try {
    await NotificationModel.unsubscribe(subscription.endpoint);
  } finally {
    await subscription.unsubscribe();
  }
}

/** Для выхода JWT не нужен: старый endpoint push-сервис больше не примет. */
export async function unsubscribePushLocally(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  await subscription?.unsubscribe();
}
