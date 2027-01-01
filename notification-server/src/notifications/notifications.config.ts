import type { Provider } from '@nestjs/common';
import * as webPush from 'web-push';

export const WEB_PUSH_CONFIG = Symbol('WEB_PUSH_CONFIG');

export interface WebPushConfig {
  publicKey: string;
  sendNotification: typeof webPush.sendNotification;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Нет переменной окружения ${name}`);
  return value;
}

export const webPushConfigProvider: Provider<WebPushConfig> = {
  provide: WEB_PUSH_CONFIG,
  useFactory: () => {
    const publicKey = required('VAPID_PUBLIC_KEY');
    const privateKey = required('VAPID_PRIVATE_KEY');
    const subject = required('VAPID_SUBJECT');
    webPush.setVapidDetails(subject, publicKey, privateKey);
    return {
      publicKey,
      sendNotification: webPush.sendNotification.bind(webPush),
    };
  },
};
