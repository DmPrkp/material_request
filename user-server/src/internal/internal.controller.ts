import {
  BadGatewayException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';

import { Public } from '~/auth/decorators';
import { logError } from '~/common/error-log';
import { UsersService } from '~/users/users.service';
import { parseIds, toUserName } from '~/users/user-name';
import { InternalNotificationDto } from './internal.dto';

const DEFAULT_NOTIFICATION_URL = 'http://notification-server:4950/notification/api/v1';

/**
 * Только для других сервисов по внутренней сети compose (без JWT пользователя).
 * Снаружи закрыто nginx: `location ^~ /user/api/v1/internal/ { return 404; }`.
 */
@Controller('internal')
export class InternalController {
  constructor(private readonly usersService: UsersService) {}

  @Public()
  @Get('user-names')
  async userNames(@Query('ids') ids: string | undefined) {
    const users = await this.usersService.findByIds(parseIds(ids));
    return users.map(toUserName);
  }

  /**
   * Совместимость со старыми production-контейнерами во время rolling update.
   * Push живёт в notification-server; user-server больше не читает таблицы уведомлений.
   */
  @Public()
  @Post('notifications')
  @HttpCode(HttpStatus.ACCEPTED)
  async notify(@Body() dto: InternalNotificationDto): Promise<unknown> {
    const baseUrl = (process.env.NOTIFICATION_SERVER_URL || DEFAULT_NOTIFICATION_URL).replace(/\/$/, '');
    try {
      const response = await fetch(`${baseUrl}/internal/notifications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dto),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`notification-server ответил ${response.status}`);
      return await response.json();
    } catch (error) {
      logError('notification-server', error);
      throw new BadGatewayException('Сервис уведомлений недоступен');
    }
  }
}
