import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Database } from '~/db/db.module';
import { logError } from '~/common/error-log';
import type { DeliveryJob } from '~/db/schema';
import type { NotificationAction } from './actions';
import { DeliveryWorker } from './delivery.worker';
import type { WebPushConfig } from './notifications.config';

vi.mock('~/common/error-log', () => ({ logError: vi.fn() }));

const job = (overrides: Partial<DeliveryJob> = {}): DeliveryJob => ({
  id: 1,
  userId: 5,
  notificationId: 10,
  endpoint: 'https://push.test/device',
  p256dh: 'p256',
  auth: 'auth',
  status: 'processing',
  attempts: 0,
  nextAttemptAt: new Date(),
  lockedAt: new Date(),
  lastError: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

function setup(
  notification: Record<string, unknown> | undefined,
  sendResult: 'ok' | { statusCode: number } = 'ok',
) {
  const updatedSets: Array<Record<string, unknown>> = [];
  const deletedWhere = vi.fn().mockResolvedValue(undefined);
  const whereUpdate = vi.fn().mockResolvedValue(undefined);
  const update = vi.fn(() => ({
    set: vi.fn((values: Record<string, unknown>) => {
      updatedSets.push(values);
      return { where: whereUpdate };
    }),
  }));
  const deleteQuery = vi.fn(() => ({ where: deletedWhere }));
  const select = vi.fn(() => ({
    from: vi.fn(() => ({
      where: vi.fn(() => ({ limit: vi.fn().mockResolvedValue(notification ? [notification] : []) })),
    })),
  }));
  const sendNotification =
    sendResult === 'ok'
      ? vi.fn().mockResolvedValue({ statusCode: 201 })
      : vi.fn().mockRejectedValue(sendResult);
  const db = { select, update, delete: deleteQuery } as unknown as Database;
  const config = { publicKey: 'pub', sendNotification } as WebPushConfig;

  return { worker: new DeliveryWorker(db, config), sendNotification, updatedSets, deletedWhere };
}

const stored = (actions: NotificationAction[] = ['open', 'dismiss']) => ({
  id: 10,
  title: 'Заявка',
  message: 'Текст',
  url: '/ru/companies',
  actionType: null,
  actionId: null,
  actions,
  deletedAt: null,
});

describe('DeliveryWorker', () => {
  beforeEach(() => vi.clearAllMocks());

  it('отправляет push с actions и завершает задачу статусом sent', async () => {
    const { worker, sendNotification, updatedSets } = setup(stored(['approve', 'reject', 'dismiss']));
    await worker.processOne(job());

    expect(sendNotification).toHaveBeenCalledTimes(1);
    const body = JSON.parse(sendNotification.mock.calls[0][1] as string);
    expect(body).toMatchObject({
      title: 'Заявка',
      url: '/ru/companies',
      actions: ['approve', 'reject', 'dismiss'],
    });
    expect(updatedSets).toEqual([expect.objectContaining({ status: 'sent' })]);
  });

  it('не отправляет push для скрытого уведомления', async () => {
    const { worker, sendNotification, updatedSets } = setup({ ...stored(), deletedAt: new Date() });
    await worker.processOne(job());
    expect(sendNotification).not.toHaveBeenCalled();
    expect(updatedSets[0]).toMatchObject({ status: 'discarded' });
  });

  it('при 410 удаляет только подписку этой задачи и не делает retry', async () => {
    const { worker, updatedSets, deletedWhere } = setup(stored(), { statusCode: 410 });
    await worker.processOne(job({ attempts: 2 }));

    expect(updatedSets[0]).toMatchObject({ status: 'discarded' });
    expect(deletedWhere).toHaveBeenCalledTimes(1);
  });

  it('планирует retry и после пятой ошибки ставит failed', async () => {
    const first = setup(stored(), { statusCode: 500 });
    await first.worker.processOne(job({ attempts: 0 }));
    expect(first.updatedSets[0]).toMatchObject({ status: 'pending', attempts: 1 });
    expect(logError).toHaveBeenCalled();

    const last = setup(stored(), { statusCode: 500 });
    await last.worker.processOne(job({ attempts: 4 }));
    expect(last.updatedSets[0]).toMatchObject({ status: 'failed', attempts: 5 });
  });
});
