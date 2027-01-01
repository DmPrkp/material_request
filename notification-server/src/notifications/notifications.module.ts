import { Module } from '@nestjs/common';

import { DeliveryWorker } from './delivery.worker';
import { webPushConfigProvider } from './notifications.config';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, DeliveryWorker, webPushConfigProvider],
  exports: [NotificationsService],
})
export class NotificationsModule {}
