import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';

import { logError } from '~/common/error-log';
import { DB, type Database } from '~/db/db.module';
import { type Notification, notifications, pushSubscriptions } from '~/db/schema';
import { WEB_PUSH_CONFIG, type WebPushConfig } from './notifications.config';
import type { CreateSubscriptionDto, RemoveSubscriptionDto } from './dto/subscription.dto';

const HISTORY_LIMIT = 50;

export interface NotificationPayload {
  title: string;
  message: string;
  url: string;
  actionType?: string | null;
  actionId?: number | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(WEB_PUSH_CONFIG) private readonly config: WebPushConfig,
  ) {}

  get publicKey(): string {
    return this.config.publicKey;
  }

  list(userId: number): Promise<Notification[]> {
    return this.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.deletedAt)))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(HISTORY_LIMIT);
  }

  /** Мягкое удаление только своего уведомления; повторный вызов безопасен (204). */
  async softDelete(userId: number, id: number): Promise<void> {
    const [row] = await this.db
      .update(notifications)
      .set({ deletedAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    if (!row) throw new NotFoundException('Уведомление не найдено');
  }

  /** Endpoint уникален глобально: после смены аккаунта браузер привязывается к новому владельцу. */
  async subscribe(userId: number, dto: CreateSubscriptionDto): Promise<boolean> {
    const [existing] = await this.db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, dto.endpoint))
      .limit(1);

    await this.db
      .insert(pushSubscriptions)
      .values({
        userId,
        endpoint: dto.endpoint,
        p256dh: dto.keys.p256dh,
        auth: dto.keys.auth,
        locale: dto.locale,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          userId,
          p256dh: dto.keys.p256dh,
          auth: dto.keys.auth,
          locale: dto.locale,
          updatedAt: new Date(),
        },
      });

    return !existing;
  }

  async unsubscribe(userId: number, dto: RemoveSubscriptionDto): Promise<void> {
    await this.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, dto.endpoint)));
  }

  async sendToUsers(userIds: readonly number[], payload: NotificationPayload): Promise<number> {
    const ids = [...new Set(userIds)];
    await Promise.all(ids.map((userId) => this.sendToUser(userId, payload)));
    return ids.length;
  }

  async sendToUser(userId: number, payload: NotificationPayload): Promise<Notification> {
    if (!payload.url.startsWith('/') || payload.url.startsWith('//')) {
      throw new BadRequestException('Ссылка уведомления должна быть внутренней');
    }
    if ((payload.actionType == null) !== (payload.actionId == null)) {
      throw new BadRequestException('actionType и actionId передаются только вместе');
    }

    const values: typeof notifications.$inferInsert = {
      userId,
      title: payload.title,
      message: payload.message,
      url: payload.url,
      ...(payload.actionType != null && payload.actionId != null
        ? { actionType: payload.actionType, actionId: payload.actionId }
        : {}),
    };
    const [notification] = await this.db.insert(notifications).values(values).returning();
    const subscriptions = await this.db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));

    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await this.config.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            JSON.stringify(payload),
            { TTL: 300 },
          );
        } catch (error) {
          const statusCode = (error as { statusCode?: unknown }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await this.db
              .delete(pushSubscriptions)
              .where(
                and(
                  eq(pushSubscriptions.userId, userId),
                  eq(pushSubscriptions.endpoint, subscription.endpoint),
                ),
              );
            return;
          }
          const code = (error as { code?: unknown }).code;
          logError(
            'web-push',
            new Error(`Доставка не удалась${code ? `: ${String(code)}` : ''}`, { cause: error }),
          );
        }
      }),
    );

    return notification;
  }
}
