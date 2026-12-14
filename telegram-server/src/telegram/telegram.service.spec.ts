import { ServiceUnavailableException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TelegramService } from './telegram.service';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('TelegramService', () => {
  it('без токена отправка — 503', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    const service = new TelegramService();
    await expect(service.sendMessage(1, 'hi')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('без webhook не запускает long polling', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'token');
    vi.stubEnv('TELEGRAM_WEBHOOK_URL', '');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', '');
    const fetch = vi.spyOn(globalThis, 'fetch');
    const service = new TelegramService();

    await service.onApplicationBootstrap();

    expect(fetch).not.toHaveBeenCalled();
  });
});
