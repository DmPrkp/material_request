import { Inject, Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { and, eq, inArray, lte, or } from 'drizzle-orm';

import { logError } from '~/common/error-log';
import { DB, type Database } from '~/db/db.module';
import { type DeliveryJob, deliveryJobs, notifications, pushSubscriptions } from '~/db/schema';
import type { NotificationAction } from './actions';
import { WEB_PUSH_CONFIG, type WebPushConfig } from './notifications.config';

const BATCH_SIZE = 20;
const POLL_MS = 1000;
const LOCK_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const PUSH_TTL = 300;

export interface PushPayload {
  title: string;
  message: string;
  url?: string;
  actionType?: string;
  actionId?: number;
  actions: NotificationAction[];
}

@Injectable()
export class DeliveryWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(WEB_PUSH_CONFIG) private readonly config: WebPushConfig,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.processBatch().catch((error) => {
        logError('delivery-worker', error);
      });
    }, POLL_MS);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async processBatch(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const claimed = await this.claimBatch();
      await Promise.all(claimed.map((job) => this.processOne(job)));
      return claimed.length;
    } finally {
      this.running = false;
    }
  }

  async claimBatch(): Promise<DeliveryJob[]> {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - LOCK_TIMEOUT_MS);

    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ job: deliveryJobs })
        .from(deliveryJobs)
        .where(
          or(
            and(eq(deliveryJobs.status, 'pending'), lte(deliveryJobs.nextAttemptAt, now)),
            and(eq(deliveryJobs.status, 'processing'), lte(deliveryJobs.lockedAt, staleBefore)),
          ),
        )
        .limit(BATCH_SIZE)
        .for('update', { skipLocked: true });

      if (!rows.length) return [];
      const ids = rows.map(({ job }) => job.id);
      await tx
        .update(deliveryJobs)
        .set({ status: 'processing', lockedAt: now, updatedAt: now })
        .where(inArray(deliveryJobs.id, ids));

      return rows.map(({ job }) => ({ ...job, status: 'processing' as const, lockedAt: now }));
    });
  }

  async processOne(job: DeliveryJob): Promise<void> {
    try {
      const [notification] = await this.db
        .select()
        .from(notifications)
        .where(eq(notifications.id, job.notificationId))
        .limit(1);

      if (!notification || notification.deletedAt) {
        await this.finish(job.id, 'discarded', null);
        return;
      }

      const payload: PushPayload = {
        title: notification.title,
        message: notification.message,
        actions: notification.actions,
      };
      if (notification.url) payload.url = notification.url;
      if (notification.actionType && notification.actionId != null) {
        payload.actionType = notification.actionType;
        payload.actionId = notification.actionId;
      }

      await this.config.sendNotification(
        {
          endpoint: job.endpoint,
          keys: { p256dh: job.p256dh, auth: job.auth },
        },
        JSON.stringify(payload),
        { TTL: PUSH_TTL, timeout: 10_000 },
      );

      await this.finish(job.id, 'sent', null);
    } catch (error) {
      const statusCode = (error as { statusCode?: unknown }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await this.finish(job.id, 'discarded', `Подписка недействительна (${statusCode})`);
        await this.db
          .delete(pushSubscriptions)
          .where(and(eq(pushSubscriptions.userId, job.userId), eq(pushSubscriptions.endpoint, job.endpoint)));
        return;
      }

      const code = (error as { code?: unknown }).code;
      const codeText = typeof code === 'string' || typeof code === 'number' ? String(code) : undefined;
      const message = error instanceof Error ? error.message : String(error);
      const details = codeText ? `${codeText}: ${message}` : message;
      logError(
        'web-push',
        new Error(`Доставка не удалась${codeText ? `: ${codeText}` : ''}`, { cause: error }),
      );

      const attempts = job.attempts + 1;
      const delayMs = Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 15 * 60 * 1000);
      const now = new Date();
      await this.db
        .update(deliveryJobs)
        .set({
          status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
          attempts,
          nextAttemptAt: new Date(now.getTime() + delayMs),
          lockedAt: null,
          lastError: details.slice(0, 1000),
          updatedAt: now,
        })
        .where(eq(deliveryJobs.id, job.id));
    }
  }

  private async finish(id: number, status: DeliveryJob['status'], lastError: string | null): Promise<void> {
    await this.db
      .update(deliveryJobs)
      .set({ status, lastError, lockedAt: null, updatedAt: new Date() })
      .where(eq(deliveryJobs.id, id));
  }
}
