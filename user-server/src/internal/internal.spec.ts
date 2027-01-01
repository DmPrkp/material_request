import { describe, expect, it, vi } from 'vitest';

import type { Notification } from '~/db/schema';
import { NotificationsService } from '~/notifications/notifications.service';
import { internalNotificationSchema } from './internal.dto';

const payload = {
  userIds: [5, 5, 6],
  title: 'Заявка на вступление',
  message: 'Иван хочет добавиться в компанию',
  url: '/ru/companies',
};

describe('внутренняя отправка уведомлений', () => {
  it('схлопывает повторы получателей и проверяет внутреннюю ссылку', () => {
    expect(internalNotificationSchema.parse(payload).userIds).toEqual([5, 6]);
    expect(internalNotificationSchema.safeParse({ ...payload, userIds: [] }).success).toBe(false);
    expect(internalNotificationSchema.safeParse({ ...payload, url: 'https://evil.test' }).success).toBe(
      false,
    );
    expect(internalNotificationSchema.safeParse({ ...payload, url: '//evil.test' }).success).toBe(false);
    expect(internalNotificationSchema.safeParse({ ...payload, url: '/ru/x', userIds: [0] }).success).toBe(
      false,
    );
  });

  it('принимает actionType с actionId и отвергает половину пары', () => {
    expect(
      internalNotificationSchema.safeParse({
        ...payload,
        actionType: 'company_join_request',
        actionId: 12,
      }).success,
    ).toBe(true);
    expect(
      internalNotificationSchema.safeParse({ ...payload, actionType: 'company_join_request' }).success,
    ).toBe(false);
    expect(
      internalNotificationSchema.safeParse({
        ...payload,
        actionType: 'company_join_request',
        actionId: -1,
      }).success,
    ).toBe(false);
  });

  it('sendToUsers вызывает sendToUser один раз на уникального получателя', async () => {
    const service = new NotificationsService({} as never, {} as never);
    const row = { id: 1, userId: 5 } as Notification;
    const sendToUser = vi.spyOn(service, 'sendToUser').mockResolvedValue(row);

    await expect(service.sendToUsers(payload.userIds, payload)).resolves.toBe(2);
    expect(sendToUser).toHaveBeenCalledTimes(2);
    expect(sendToUser).toHaveBeenCalledWith(5, payload);
    expect(sendToUser).toHaveBeenCalledWith(6, payload);
  });
});
