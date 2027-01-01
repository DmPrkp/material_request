import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Database } from '~/db/db.module';
import { logError } from '~/common/error-log';
import type { WebPushConfig } from './notifications.config';
import { createSubscriptionSchema } from './dto/subscription.dto';
import { NotificationsService } from './notifications.service';

vi.mock('~/common/error-log', () => ({ logError: vi.fn() }));

const subscriptionDto = {
  endpoint: 'https://push.example.test/subscription/1',
  keys: { p256dh: 'public-key', auth: 'auth-secret' },
  locale: 'ru' as const,
};

function config(sendNotification = vi.fn().mockResolvedValue({ statusCode: 201 })): WebPushConfig {
  return { publicKey: 'vapid-public', sendNotification };
}

describe('Web Push', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('принимает подписку браузера и не принимает владельца из тела', () => {
    expect(createSubscriptionSchema.parse(subscriptionDto)).toEqual(subscriptionDto);
    expect(() => createSubscriptionSchema.parse({ ...subscriptionDto, userId: 42 })).toThrow();
    expect(() =>
      createSubscriptionSchema.parse({ ...subscriptionDto, keys: { p256dh: '', auth: '' } }),
    ).toThrow();
  });

  it('привязывает новую подписку к пользователю из JWT', async () => {
    const limit = vi.fn().mockResolvedValue([]);
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn(() => ({ onConflictDoUpdate }));
    const insert = vi.fn(() => ({ values }));
    const db = { select, insert } as unknown as Database;

    const created = await new NotificationsService(db, config()).subscribe(42, subscriptionDto);

    expect(created).toBe(true);
    expect(values).toHaveBeenCalledWith({
      userId: 42,
      endpoint: subscriptionDto.endpoint,
      p256dh: 'public-key',
      auth: 'auth-secret',
      locale: 'ru',
    });
  });

  it('сохраняет историю и отправляет уведомление на все устройства', async () => {
    const row = { id: 7, userId: 42, title: 'Заголовок', message: 'Текст', url: '/ru/notifications' };
    const returning = vi.fn().mockResolvedValue([row]);
    const values = vi.fn(() => ({ returning }));
    const insert = vi.fn(() => ({ values }));
    const subscriptions = [
      { endpoint: 'https://push.example.test/1', p256dh: 'one', auth: 'first' },
      { endpoint: 'https://push.example.test/2', p256dh: 'two', auth: 'second' },
    ];
    const where = vi.fn().mockResolvedValue(subscriptions);
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const db = { insert, select } as unknown as Database;
    const sendNotification = vi.fn().mockResolvedValue({ statusCode: 201 });
    const service = new NotificationsService(db, config(sendNotification));

    await expect(
      service.sendToUser(42, { title: 'Заголовок', message: 'Текст', url: '/ru/notifications' }),
    ).resolves.toBe(row);

    expect(values).toHaveBeenCalledWith({
      userId: 42,
      title: 'Заголовок',
      message: 'Текст',
      url: '/ru/notifications',
    });
    expect(sendNotification).toHaveBeenCalledTimes(2);
  });

  it('удаляет недействительный endpoint, а остальные ошибки только логирует', async () => {
    const returning = vi.fn().mockResolvedValue([{ id: 8 }]);
    const values = vi.fn(() => ({ returning }));
    const insert = vi.fn(() => ({ values }));
    const subscriptions = [
      { endpoint: 'https://push.example.test/expired', p256dh: 'one', auth: 'first' },
      { endpoint: 'https://push.example.test/error', p256dh: 'two', auth: 'second' },
    ];
    const where = vi.fn().mockResolvedValue(subscriptions);
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const deleteWhere = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn(() => ({ where: deleteWhere }));
    const db = { insert, select, delete: remove } as unknown as Database;
    const sendNotification = vi
      .fn()
      .mockRejectedValueOnce({ statusCode: 410 })
      .mockRejectedValueOnce(new Error('push unavailable'));
    const service = new NotificationsService(db, config(sendNotification));

    await expect(
      service.sendToUser(42, { title: 'Title', message: 'Message', url: '/en/notifications' }),
    ).resolves.toEqual({ id: 8 });

    expect(remove).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledTimes(1);
  });

  it('не отправляет наружные ссылки в уведомлении', async () => {
    const service = new NotificationsService({} as Database, config());

    await expect(
      service.sendToUser(42, { title: 'Title', message: 'Message', url: 'https://example.test' }),
    ).rejects.toThrow('внутренней');
    await expect(
      service.sendToUser(42, { title: 'Title', message: 'Message', url: '//example.test' }),
    ).rejects.toThrow('внутренней');
  });

  it('сохраняет метаданные действия и требует их пару', async () => {
    const returning = vi.fn().mockResolvedValue([{ id: 9 }]);
    const values = vi.fn(() => ({ returning }));
    const insert = vi.fn(() => ({ values }));
    const subWhere = vi.fn().mockResolvedValue([]);
    const from = vi.fn(() => ({ where: subWhere }));
    const select = vi.fn(() => ({ from }));
    const db = { insert, select } as unknown as Database;
    const service = new NotificationsService(db, config());

    const withAction = {
      title: 'Заявка',
      message: 'Хочет вступить',
      url: '/ru/notifications',
      actionType: 'company_join_request',
      actionId: 77,
    };
    await service.sendToUser(42, withAction);
    expect(values).toHaveBeenCalledWith({ userId: 42, ...withAction });

    await expect(service.sendToUser(42, { ...withAction, actionId: null })).rejects.toThrow('только вместе');
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it('softDelete ставит deleted_at только владельцу уведомления и не находит чужое', async () => {
    const returning = vi
      .fn()
      .mockResolvedValueOnce([{ id: 5 }])
      .mockResolvedValueOnce([]);
    const where = vi.fn(() => ({ returning }));
    const set = vi.fn(() => ({ where }));
    const update = vi.fn(() => ({ set }));
    const service = new NotificationsService({ update } as unknown as Database, config());

    await expect(service.softDelete(42, 5)).resolves.toBeUndefined();
    expect(set).toHaveBeenCalledWith({ deletedAt: expect.any(Date) });
    await expect(service.softDelete(42, 99)).rejects.toThrow('не найдено');
  });

  it('список запрашивает только неудалённые мягко записи', async () => {
    const limit = vi.fn().mockResolvedValue([]);
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const service = new NotificationsService({ select } as unknown as Database, config());

    await expect(service.list(42)).resolves.toEqual([]);
    expect(where).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledWith(50);
  });
});
