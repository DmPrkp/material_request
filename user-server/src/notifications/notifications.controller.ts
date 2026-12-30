import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { CurrentUser, Public } from '~/auth/decorators';
import type { PublicUser } from '~/users/public-user';
import { CreateSubscriptionDto, RemoveSubscriptionDto } from './dto/subscription.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Public()
  @Get('public-key')
  publicKey(): { publicKey: string } {
    return { publicKey: this.notificationsService.publicKey };
  }

  @Get()
  list(@CurrentUser() user: PublicUser) {
    return this.notificationsService.list(user.id);
  }

  @Post('subscription')
  @HttpCode(HttpStatus.NO_CONTENT)
  async subscribe(@CurrentUser() user: PublicUser, @Body() dto: CreateSubscriptionDto): Promise<void> {
    const created = await this.notificationsService.subscribe(user.id, dto);
    if (!created) return;

    const welcome =
      dto.locale === 'en'
        ? {
            title: 'Notifications enabled',
            message: 'You will now receive notifications on this device.',
            url: '/en/notifications',
          }
        : {
            title: 'Уведомления включены',
            message: 'Теперь уведомления будут приходить на это устройство.',
            url: '/ru/notifications',
          };
    await this.notificationsService.sendToUser(user.id, welcome);
  }

  @Delete('subscription')
  @HttpCode(HttpStatus.NO_CONTENT)
  unsubscribe(@CurrentUser() user: PublicUser, @Body() dto: RemoveSubscriptionDto): Promise<void> {
    return this.notificationsService.unsubscribe(user.id, dto);
  }
}
