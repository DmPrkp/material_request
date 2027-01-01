import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { Public } from '~/auth/decorators';
import { NotificationsService } from '~/notifications/notifications.service';
import { InternalNotificationDto } from './internal.dto';

@Controller('internal')
export class InternalController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /** Вызывается только сервисами по сети compose; nginx этот путь наружу не пускает. */
  @Public()
  @Post('notifications')
  @HttpCode(HttpStatus.ACCEPTED)
  notify(@Body() dto: InternalNotificationDto): Promise<{ queued: number }> {
    return this.notificationsService.enqueue(dto);
  }
}
