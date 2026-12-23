import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { afterEach, beforeEach, describe, expect, it, vi, type Mocked } from 'vitest';
import type { NewUser, User } from '~/db/schema';
import { UsersService } from '~/users/users.service';
import { YandexAuthService } from './yandex-auth.service';

const profile = {
  id: '1000034426',
  client_id: 'client-id',
  login: 'ivan',
  first_name: 'Иван',
  last_name: 'Иванов',
  display_name: 'Ivan',
  real_name: 'Иван Иванов',
  default_email: 'Ivan@yandex.ru',
};

const ivan: User = {
  id: 2,
  login: 'ivan',
  password: 'hash',
  firstName: 'Иван',
  lastName: 'Иванов',
  email: 'ivan@yandex.ru',
  emailVerifiedAt: new Date(),
  telegramId: null,
  yandexId: null,
  role: 'USER',
  createdAt: new Date(),
  updatedAt: new Date(),
};

type UsersMock = Mocked<
  Pick<UsersService, 'create' | 'findByLogin' | 'findByYandexId' | 'findByVerifiedEmail' | 'linkYandex'>
>;

describe('YandexAuthService', () => {
  let users: UsersMock;
  let service: YandexAuthService;
  let jwt: JwtService;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    users = {
      create: vi.fn((data: NewUser) => Promise.resolve({ ...ivan, ...data }) as User),
      findByLogin: vi.fn().mockResolvedValue(null),
      findByYandexId: vi.fn().mockResolvedValue(null),
      findByVerifiedEmail: vi.fn().mockResolvedValue(null),
      linkYandex: vi.fn((id, yandexId) => Promise.resolve({ ...ivan, id, yandexId })),
    };
    jwt = new JwtService({ secret: 'test-secret' });
    service = new YandexAuthService(
      new ConfigService({
        YANDEX_CLIENT_ID: 'client-id',
        YANDEX_CLIENT_SECRET: 'client-secret',
        APP_URL: 'https://zayavka.app',
      }),
      jwt,
      users as unknown as UsersService,
    );
    fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'yandex-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(profile), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('выдаёт ссылку с подписанным state и callback из APP_URL', async () => {
    const { authorizationUrl } = service.start();
    const url = new URL(authorizationUrl);

    expect(url.origin).toBe('https://oauth.yandex.ru');
    expect(url.searchParams.get('client_id')).toBe('client-id');
    expect(url.searchParams.get('redirect_uri')).toBe('https://zayavka.app/ru/auth');
    expect(await jwt.verifyAsync(url.searchParams.get('state')!)).toMatchObject({
      kind: 'yandex-oauth',
    });
  });

  it('обменивает код на backend и создаёт пользователя с подтверждённой почтой', async () => {
    const state = new URL(service.start().authorizationUrl).searchParams.get('state')!;

    const user = await service.authenticate({ code: 'confirmation-code', state });

    const tokenRequest = fetchMock.mock.calls[0];
    expect(tokenRequest[0]).toBe('https://oauth.yandex.ru/token');
    expect(String(tokenRequest[1].body)).toContain('code=confirmation-code');
    expect(String(tokenRequest[1].body)).toContain('client_secret=client-secret');
    expect(fetchMock.mock.calls[1][1].headers).toEqual({ Authorization: 'OAuth yandex-token' });
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Иван',
        lastName: 'Иванов',
        email: 'ivan@yandex.ru',
        emailVerifiedAt: expect.any(Date),
        yandexId: profile.id,
      }),
    );
    expect(user.password).not.toBe('yandex-token');
  });

  it('привязывает Яндекс к аккаунту с той же подтверждённой почтой', async () => {
    users.findByVerifiedEmail.mockResolvedValue(ivan);
    const state = new URL(service.start().authorizationUrl).searchParams.get('state')!;

    const user = await service.authenticate({ code: 'confirmation-code', state });

    expect(users.linkYandex).toHaveBeenCalledWith(ivan.id, profile.id);
    expect(users.create).not.toHaveBeenCalled();
    expect(user.yandexId).toBe(profile.id);
  });

  it('не ходит в Яндекс с чужим или протухшим state', async () => {
    await expect(
      service.authenticate({ code: 'confirmation-code', state: 'invalid' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('без настроек OAuth выключен, а старт отвечает 503', () => {
    const disabled = new YandexAuthService(new ConfigService({}), jwt, users as unknown as UsersService);

    expect(disabled.enabled).toBe(false);
    expect(() => disabled.start()).toThrow(ServiceUnavailableException);
  });
});
