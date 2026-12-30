import BaseModel from "./BaseModel";

export interface AppNotification {
  id: number | string;
  title: string;
  message: string;
  createdAt: string;
  url?: string;
}

export default class NotificationModel extends BaseModel {
  static apiVersion = "/user/api/v1";

  static async publicKey(): Promise<string | undefined> {
    const response = await this.get<{ publicKey: string }>(
      "/notifications/public-key",
    );
    return response?.publicKey;
  }

  static list() {
    return this.get<AppNotification[]>("/notifications");
  }

  static subscribe(subscription: PushSubscription, locale: "ru" | "en") {
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
      throw new Error("Браузер вернул неполную push-подписку");
    }

    return this.post<void>({
      params: "/notifications/subscription",
      body: {
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        locale,
      },
    });
  }

  static unsubscribe(endpoint: string) {
    return this.delete({
      params: "/notifications/subscription",
      opts: { body: JSON.stringify({ endpoint }) },
    });
  }
}
