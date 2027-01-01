import { Injectable } from '@nestjs/common';

import { logError } from '~/common/error-log';

/**
 * Имена пользователей и отправка push/истории — в user-server. Ходим по внутренней
 * сети compose мимо nginx: ручки `/internal/` nginx наружу не пропускает (location ^~).
 * Таймаут обязателен: зависший user-server не должен держать ответы company-server.
 */
const DEFAULT_URL = 'http://user-server:4200/user/api/v1';
const TIMEOUT_MS = 5000;

export type UserNameView = { id: number; firstName: string; lastName: string | null };

export type NotificationPayload = {
  title: string;
  message: string;
  url: string;
  /** Метаданные действия из уведомления (кнопки «Принять»/«Отклонить» в клиенте). */
  actionType?: string;
  actionId?: number;
};

@Injectable()
export class UserServerClient {
  private readonly baseUrl = (process.env.USER_SERVER_URL || DEFAULT_URL).replace(/\/$/, '');

  /** Имена по id; при недоступности user-server — [], имя в уведомлении заменится на id. */
  async namesOf(userIds: readonly number[]): Promise<UserNameView[]> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return [];
    try {
      const response = await fetch(`${this.baseUrl}/internal/user-names?ids=${ids.join(',')}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        logError('user-server', new Error(`user-names ответил ${response.status}`));
        return [];
      }
      return (await response.json()) as UserNameView[];
    } catch (error) {
      logError('user-server', error);
      return [];
    }
  }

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
        logError('user-server', new Error(`internal/notifications ответил ${response.status}`));
        return false;
      }
      return true;
    } catch (error) {
      logError('user-server', error);
      return false;
    }
  }
}
