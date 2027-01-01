import { BadGatewayException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { UsersService } from '~/users/users.service';
import { InternalController } from './internal.controller';
import { internalNotificationSchema } from './internal.dto';

const payload = {
  userIds: [5, 6],
  title: 'Заявка на вступление',
  message: 'Иван хочет добавиться в компанию',
  url: '/ru/companies',
};

describe('внутренняя отправка уведомлений', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('схлопывает повторы получателей и проверяет внутреннюю ссылку', () => {
    expect(internalNotificationSchema.parse({ ...payload, userIds: [5, 5] }).userIds).toEqual([5]);
    expect(internalNotificationSchema.safeParse({ ...payload, userIds: [] }).success).toBe(false);
    expect(internalNotificationSchema.safeParse({ ...payload, url: 'https://evil.test' }).success).toBe(
      false,
    );
    expect(internalNotificationSchema.safeParse({ ...payload, url: '//evil.test' }).success).toBe(false);
  });

  it('проксирует старый внутренний адрес в notification-server', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ queued: 1 }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const controller = new InternalController({} as UsersService);

    await expect(controller.notify(payload)).resolves.toEqual({ queued: 1 });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://notification-server:4950/notification/api/v1/internal/notifications',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(payload) }),
    );
  });

  it('при недоступности notification-server отвечает 502', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const controller = new InternalController({} as UsersService);

    await expect(controller.notify(payload)).rejects.toBeInstanceOf(BadGatewayException);
  });
});
