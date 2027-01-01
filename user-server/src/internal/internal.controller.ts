import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';

import { Public } from '~/auth/decorators';
import { NotificationsService } from '~/notifications/notifications.service';
import { UsersService } from '~/users/users.service';
import { parseIds, toUserName } from '~/users/user-name';
import { InternalNotificationDto } from './internal.dto';

/**
 * Только для других сервисов по внутренней сети compose (без JWT пользователя).
 * Снаружи закрыто nginx: `location ^~ /user/api/v1/internal/ { return 404; }`.
 * На проде порт user-server наружу не опубликован (expose), поэтому @Public() здесь
 * не делает ручки доступными из интернета.
 */
@Controller('internal')
export class InternalController {
  constructor(
    private readonly usersService: UsersService,
    private readonly notificationsService: NotificationsService,
  ) {}

  @Public()
  @Get('user-names')
  async userNames(@Query('ids') ids: string | undefined) {
    const users = await this.usersService.findByIds(parseIds(ids));
    return users.map(toUserName);
  }

  @Public()
  @Post('notifications')
  @HttpCode(HttpStatus.OK)
  async notify(@Body() dto: InternalNotificationDto): Promise<{ sent: number }> {
    return { sent: await this.notificationsService.sendToUsers(dto.userIds, dto) };
  }
}
