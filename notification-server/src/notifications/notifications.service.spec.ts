import { describe, expect, it, vi } from 'vitest';

import type { InternalNotification } from '~/internal/internal.dto';
import type { Database } from '~/db/db.module';
import { deliveryJobs, notifications, pushSubscriptions } from '~/db/schema';
import { NotificationsService } from './notifications.service';

const dto: InternalNotification = {
  userIds: [5, 5, 6],
  title: 'Заявка',
  message: 'Иван хочет вступить',
  url: '/ru/companies',
  actionType: 'company_join_request',
  actionId: 12,
  dedupeKey: 'company-join-request:12:requested',
};

describe('NotificationsService.enqueue', () => {
  it('создаёт историю и jobs на все устройства, пропуская конфликтный dedupeKey', async () => {
    const returned = [{ id: 101, userId: 5 }, undefined];
    const notificationReturning = vi.fn(() => {
      const row = returned.shift();
      return Promise.resolve(row ? [row] : []);
    });
    const notificationInsert = {
      values: vi.fn(() => ({
        onConflictDoNothing: vi.fn(() => ({ returning: notificationReturning })),
      })),
    };
    const jobInsert = {
      values: vi.fn(() => ({ onConflictDoNothing: vi.fn().mockResolvedValue(undefined) })),
    };
    const insert = vi.fn((table: unknown) => (table === notifications ? notificationInsert : jobInsert));
    const subscriptions = [
      { id: 1, endpoint: 'https://push.test/one', p256dh: 'one', auth: 'a' },
      { id: 2, endpoint: 'https://push.test/two', p256dh: 'two', auth: 'b' },
    ];
    const tx = {
      insert,
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn().mockResolvedValue(subscriptions) })) })),
    };
    const db = { transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(tx)) } as unknown as Database;
    const sendNotification = vi.fn();
    const service = new NotificationsService(db, { publicKey: 'pub', sendNotification });

    await expect(service.enqueue(dto)).resolves.toEqual({ queued: 1 });
    expect(notificationReturning).toHaveBeenCalledTimes(2);
    expect(jobInsert.values).toHaveBeenCalledTimes(1);
    const jobs: Array<Record<string, unknown>> = jobInsert.values.mock.calls[0][0];
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ notificationId: 101, status: 'pending', userId: 5 });
    expect(sendNotification).not.toHaveBeenCalled();
    expect(insert).toHaveBeenCalledWith(notifications);
    expect(insert).toHaveBeenCalledWith(deliveryJobs);
    expect(insert).not.toHaveBeenCalledWith(pushSubscriptions);
  });

  it('сохраняет историю даже без подписок', async () => {
    const returning = vi.fn().mockResolvedValue([{ id: 1, userId: 5 }]);
    const values = vi.fn(() => ({ onConflictDoNothing: vi.fn(() => ({ returning })) }));
    const insert = vi.fn(() => ({ values }));
    const tx = {
      insert,
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn().mockResolvedValue([]) })) })),
    };
    const db = { transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(tx)) } as unknown as Database;
    const service = new NotificationsService(db, {
      publicKey: 'pub',
      sendNotification: vi.fn(),
    });

    await expect(
      service.enqueue({ userIds: [5], title: 'Только история', message: 'Текст' }),
    ).resolves.toEqual({ queued: 1 });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ actions: ['dismiss'], userId: 5 }));
  });
});
