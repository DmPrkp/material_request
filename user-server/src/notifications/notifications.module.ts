import { Module } from '@nestjs/common';

import { webPushConfigProvider } from './notifications.config';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, webPushConfigProvider],
  exports: [NotificationsService],
})
export class NotificationsModule {}
