import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';

import type { InternalNotification } from '~/internal/internal.dto';
import { DB, type Database } from '~/db/db.module';
import { type DeliveryJobStatus, deliveryJobs, notifications, pushSubscriptions } from '~/db/schema';
import { actionsFor, type NotificationAction } from './actions';
import { WEB_PUSH_CONFIG, type WebPushConfig } from './notifications.config';
import type { CreateSubscriptionDto, RemoveSubscriptionDto } from './dto/subscription.dto';

const HISTORY_LIMIT = 50;

export interface PublicNotification {
  id: number;
  title: string;
  message: string;
  url: string | null;
  actionType: string | null;
  actionId: number | null;
  actions: NotificationAction[];
  deletedAt: Date | null;
  createdAt: Date;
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

  list(userId: number): Promise<PublicNotification[]> {
    return this.db
      .select({
        id: notifications.id,
        title: notifications.title,
        message: notifications.message,
        url: notifications.url,
        actionType: notifications.actionType,
        actionId: notifications.actionId,
        actions: notifications.actions,
        deletedAt: notifications.deletedAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.deletedAt)))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(HISTORY_LIMIT);
  }

  async subscribe(userId: number, dto: CreateSubscriptionDto): Promise<void> {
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
  }

  async unsubscribe(userId: number, dto: RemoveSubscriptionDto): Promise<void> {
    await this.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, dto.endpoint)));
  }

  async softDelete(userId: number, id: number): Promise<void> {
    const [row] = await this.db
      .update(notifications)
      .set({ deletedAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    if (!row) throw new NotFoundException('Уведомление не найдено');
  }

  /** Быстрая фиксация истории и jobs в PostgreSQL; FCM вызывает только worker. */
  async enqueue(dto: InternalNotification): Promise<{ queued: number }> {
    const actions = actionsFor(dto);
    const userIds = [...new Set(dto.userIds)];
    const status: DeliveryJobStatus = 'pending';

    return this.db.transaction(async (tx) => {
      let queued = 0;

      for (const userId of userIds) {
        const [notification] = await tx
          .insert(notifications)
          .values({
            userId,
            title: dto.title,
            message: dto.message,
            url: dto.url ?? null,
            actionType: dto.actionType ?? null,
            actionId: dto.actionId ?? null,
            actions,
            dedupeKey: dto.dedupeKey ?? null,
          })
          .onConflictDoNothing()
          .returning();

        if (!notification) continue;
        queued++;

        const subscriptions = await tx
          .select()
          .from(pushSubscriptions)
          .where(eq(pushSubscriptions.userId, userId));

        if (!subscriptions.length) continue;

        await tx
          .insert(deliveryJobs)
          .values(
            subscriptions.map((subscription) => ({
              userId,
              notificationId: notification.id,
              endpoint: subscription.endpoint,
              p256dh: subscription.p256dh,
              auth: subscription.auth,
              status,
            })),
          )
          .onConflictDoNothing();
      }

      return { queued };
    });
  }
}
