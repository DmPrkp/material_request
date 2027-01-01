import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { AuthModule } from './auth/auth.module';
import { DbModule } from './db/db.module';
import { InternalModule } from './internal/internal.module';
import { HealthController } from './notifications/health.controller';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DbModule,
    AuthModule,
    NotificationsModule,
    InternalModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
