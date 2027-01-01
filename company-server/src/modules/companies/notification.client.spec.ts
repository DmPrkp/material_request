import { afterEach, describe, expect, it, vi } from 'vitest';

import { logError } from '~/common/error-log';
import { NotificationClient } from './notification.client';

vi.mock('~/common/error-log', () => ({ logError: vi.fn() }));

const BASE_URL = 'http://notification-server:4950/notification/api/v1';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('NotificationClient', () => {
  it('шлёт POST на /internal/notifications с дедуплицированными userIds и принимает 202', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new NotificationClient();
    const payload = {
      title: 'Заявка на вступление',
      message: 'Иван хочет добавиться в компанию',
      url: '/ru/companies',
      actionType: 'company_join_request' as const,
      actionId: 42,
      dedupeKey: 'company-join-request:42:requested',
    };

    expect(await client.notify([7, 7, 8], payload)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/internal/notifications`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual({ userIds: [7, 8], ...payload });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(logError).not.toHaveBeenCalled();
  });

  it('при пустом списке userIds возвращает false без fetch и логов', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const client = new NotificationClient();
    expect(await client.notify([], { title: 't', message: 'm' })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });

  it('при не-ok ответе возвращает false и пишет в logError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 500 })));

    const client = new NotificationClient();
    expect(await client.notify([7], { title: 't', message: 'm' })).toBe(false);
    expect(logError).toHaveBeenCalledTimes(1);
    expect(vi.mocked(logError).mock.calls[0][0]).toBe('notification-server');
  });

  it('при ошибке сети ловит исключение, возвращает false и пишет в logError', async () => {
    const networkError = new Error('connection refused');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(networkError));

    const client = new NotificationClient();
    expect(await client.notify([7], { title: 't', message: 'm' })).toBe(false);
    expect(logError).toHaveBeenCalledWith('notification-server', networkError);
  });

  it('берёт NOTIFICATION_SERVER_URL и убирает завершающий слэш', async () => {
    vi.stubEnv('NOTIFICATION_SERVER_URL', 'http://localhost:4950/notification/api/v1/');
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new NotificationClient();
    expect(await client.notify([1], { title: 't', message: 'm' })).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://localhost:4950/notification/api/v1/internal/notifications',
    );
  });
});
