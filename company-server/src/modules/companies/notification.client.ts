import { Injectable } from '@nestjs/common';

import { logError } from '~/common/error-log';

/**
 * Push и история уведомлений — через notification-server. Ходим по внутренней сети compose
 * мимо nginx: ручки `/internal/` nginx наружу не пропускает (location ^~). Таймаут обязателен:
 * зависший notification-server не должен держать ответы company-server.
 */
const DEFAULT_URL = 'http://notification-server:4950/notification/api/v1';
const TIMEOUT_MS = 5000;

export type NotificationPayload = {
  title: string;
  message: string;
  url?: string;
  /** Метаданные действия из уведомления (кнопки «Принять»/«Отклонить» в клиенте). */
  actionType?: 'company_join_request';
  actionId?: number;
  dedupeKey?: string;
};

@Injectable()
export class NotificationClient {
  private readonly baseUrl = (process.env.NOTIFICATION_SERVER_URL || DEFAULT_URL).replace(/\/$/, '');

  /** Уведомление не должно откатывать уже записанную в БД заявку — ошибки только логируем. */
  async notify(userIds: readonly number[], payload: NotificationPayload): Promise<boolean> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return false;
    try {
      const response = await fetch(`${this.baseUrl}/internal/notifications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: ids, ...payload }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        logError('notification-server', new Error(`internal/notifications ответил ${response.status}`));
        return false;
      }
      return true;
    } catch (error) {
      logError('notification-server', error);
      return false;
    }
  }
}
