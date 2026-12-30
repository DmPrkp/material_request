import { beforeEach, describe, expect, test, vi } from "vitest";
import NotificationModel from "@/models/NotificationModel";
import {
  enablePushNotifications,
  urlBase64ToUint8Array,
} from "@/plugins/pushNotifications";

vi.mock("@/models/NotificationModel", () => ({
  default: {
    publicKey: vi.fn(),
    subscribe: vi.fn(),
  },
}));

const subscription = {
  endpoint: "https://push.example.test/subscription",
  toJSON: () => ({
    endpoint: "https://push.example.test/subscription",
    keys: { p256dh: "public", auth: "secret" },
  }),
};

describe("push notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("PushManager", function PushManager() {});
    vi.stubGlobal("Notification", {
      permission: "granted",
      requestPermission: vi.fn().mockResolvedValue("granted"),
    });
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Chrome",
    });
  });

  test("converts a VAPID key to bytes", () => {
    expect(Array.from(urlBase64ToUint8Array("QQ"))).toEqual([65]);
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });

  test("synchronizes an existing browser subscription with the current account", async () => {
    const registration = {
      pushManager: {
        getSubscription: vi.fn().mockResolvedValue(subscription),
        subscribe: vi.fn(),
      },
    };
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: vi.fn().mockResolvedValue(registration) },
    });

    await expect(enablePushNotifications("ru")).resolves.toBe("enabled");

    expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
    expect(NotificationModel.subscribe).toHaveBeenCalledWith(
      subscription,
      "ru",
    );
  });

  test("does not subscribe after permission is denied", async () => {
    vi.stubGlobal("Notification", {
      permission: "default",
      requestPermission: vi.fn().mockResolvedValue("denied"),
    });
    const registration = {
      pushManager: {
        getSubscription: vi.fn().mockResolvedValue(null),
        subscribe: vi.fn(),
      },
    };
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: vi.fn().mockResolvedValue(registration) },
    });

    await expect(enablePushNotifications("en")).resolves.toBe("denied");

    expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
    expect(NotificationModel.subscribe).not.toHaveBeenCalled();
  });
});
