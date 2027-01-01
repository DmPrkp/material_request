import { Module } from '@nestjs/common';

import { NotificationsModule } from '~/notifications/notifications.module';
import { UsersModule } from '~/users/users.module';
import { InternalController } from './internal.controller';

@Module({
  imports: [UsersModule, NotificationsModule],
  controllers: [InternalController],
})
export class InternalModule {}
