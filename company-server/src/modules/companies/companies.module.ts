import { Module } from '@nestjs/common';

import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { JoinRequestsController } from './join-requests.controller';
import { JoinRequestsService } from './join-requests.service';
import { NotificationClient } from './notification.client';
import { UserServerClient } from './user-server.client';

@Module({
  controllers: [CompaniesController, JoinRequestsController],
  providers: [CompaniesService, JoinRequestsService, UserServerClient, NotificationClient],
})
export class CompaniesModule {}
