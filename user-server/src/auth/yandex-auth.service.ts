import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import { z } from 'zod';
import type { User } from '~/db/schema';
import { hashPassword } from '~/users/password';
import { UsersService } from '~/users/users.service';
import type { YandexLoginDto } from './dto/auth.dto';

const yandexProfileSchema = z.object({
  id: z.string().min(1).max(64),
  client_id: z.string().optional(),
  login: z.string().min(1),
  first_name: z.string().nullish(),
  last_name: z.string().nullish(),
  display_name: z.string().nullish(),
  real_name: z.string().nullish(),
  default_email: z.string().nullish(),
});

type YandexProfile = z.infer<typeof yandexProfileSchema>;

@Injectable()
export class YandexAuthService {
  private readonly clientId: string | undefined;
  private readonly clientSecret: string | undefined;
  private readonly redirectUri: string;

  constructor(
    config: ConfigService,
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
  ) {
    this.clientId = config.get<string>('YANDEX_CLIENT_ID')?.trim() || undefined;
    this.clientSecret = config.get<string>('YANDEX_CLIENT_SECRET')?.trim() || undefined;
    const appUrl = config.get<string>('APP_URL') || 'http://localhost';
    this.redirectUri =
      config.get<string>('YANDEX_REDIRECT_URI')?.trim() || new URL('/ru/auth', appUrl).toString();
  }

  get enabled(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  start() {
    const { clientId } = this.credentials();
    const state = this.jwtService.sign(
      { kind: 'yandex-oauth', nonce: randomBytes(16).toString('hex') },
      { expiresIn: '10m' },
    );
    const url = new URL('https://oauth.yandex.ru/authorize');
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', this.redirectUri);
    url.searchParams.set('state', state);
    return { authorizationUrl: url.toString() };
  }

  async authenticate(dto: YandexLoginDto): Promise<User> {
    const { clientId, clientSecret } = this.credentials();
    await this.verifyState(dto.state);
    const accessToken = await this.exchangeCode(dto.code, clientId, clientSecret);
    const profile = await this.fetchProfile(accessToken, clientId);
    return this.resolveUser(profile);
  }

  private credentials() {
    if (!this.clientId || !this.clientSecret) {
      throw new ServiceUnavailableException('Yandex OAuth is not configured');
    }
    return { clientId: this.clientId, clientSecret: this.clientSecret };
  }

  private async verifyState(state: string): Promise<void> {
    try {
      const payload = await this.jwtService.verifyAsync<{ kind?: string }>(state);
      if (payload.kind !== 'yandex-oauth') throw new Error('Wrong state kind');
    } catch {
      throw new BadRequestException('Yandex login state is invalid or expired');
    }
  }

  private async exchangeCode(code: string, clientId: string, clientSecret: string): Promise<string> {
    let response: Response;
    try {
      response = await fetch('https://oauth.yandex.ru/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: clientId,
          client_secret: clientSecret,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Yandex OAuth is unavailable');
    }

    if (!response.ok) {
      if (response.status >= 500) throw new BadGatewayException('Yandex OAuth is unavailable');
      throw new BadRequestException('Yandex authorization code is invalid or expired');
    }

    const body = await this.readJson(response);
    const accessToken = (body as { access_token?: unknown }).access_token;
    if (typeof accessToken !== 'string' || !accessToken) {
      throw new BadGatewayException('Yandex OAuth returned an invalid response');
    }
    return accessToken;
  }

  private async fetchProfile(accessToken: string, clientId: string): Promise<YandexProfile> {
    let response: Response;
    try {
      response = await fetch('https://login.yandex.ru/info?format=json', {
        headers: { Authorization: `OAuth ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Yandex user info is unavailable');
    }

    if (!response.ok) throw new BadGatewayException('Yandex user info is unavailable');
    const parsed = yandexProfileSchema.safeParse(await this.readJson(response));
    if (!parsed.success || (parsed.data.client_id && parsed.data.client_id !== clientId)) {
      throw new BadGatewayException('Yandex user info returned an invalid response');
    }
    return parsed.data;
  }

  private async readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      throw new BadGatewayException('Yandex OAuth returned an invalid response');
    }
  }

  private async resolveUser(profile: YandexProfile): Promise<User> {
    const linked = await this.usersService.findByYandexId(profile.id);
    if (linked) return linked;

    const parsedEmail = profile.default_email?.trim().toLowerCase();
    const email = parsedEmail && z.email().max(320).safeParse(parsedEmail).success ? parsedEmail : null;
    if (email) {
      const existing = await this.usersService.findByVerifiedEmail(email);
      if (existing) return this.usersService.linkYandex(existing.id, profile.id);
    }

    const baseLogin = `ya_${createHash('sha256').update(profile.id).digest('hex').slice(0, 24)}`;
    const login = (await this.usersService.findByLogin(baseLogin))
      ? `${baseLogin}_${randomBytes(4).toString('hex')}`
      : baseLogin;
    const { firstName, lastName } = this.profileName(profile);

    try {
      return await this.usersService.create({
        login,
        // У OAuth-аккаунта нет известного пользователю пароля; его можно задать через сброс по почте.
        password: await hashPassword(randomBytes(32).toString('hex')),
        firstName,
        lastName,
        email,
        emailVerifiedAt: email ? new Date() : null,
        yandexId: profile.id,
      });
    } catch (error) {
      // Два одновременных первых входа не должны создавать дубль или отдавать 409.
      if (error instanceof ConflictException) {
        const concurrent = await this.usersService.findByYandexId(profile.id);
        if (concurrent) return concurrent;
      }
      throw error;
    }
  }

  private profileName(profile: YandexProfile): { firstName: string; lastName: string | null } {
    let firstName = profile.first_name?.trim() || null;
    let lastName = profile.last_name?.trim() || null;
    if (!firstName && profile.real_name?.trim()) {
      const [first, ...rest] = profile.real_name.trim().split(/\s+/);
      firstName = first;
      lastName ||= rest.join(' ') || null;
    }
    firstName ||= profile.display_name?.trim() || profile.login;
    return {
      firstName: firstName.slice(0, 100),
      lastName: lastName?.slice(0, 100) || null,
    };
  }
}
