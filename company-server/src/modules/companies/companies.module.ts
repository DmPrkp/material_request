import { Module } from '@nestjs/common';

import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { JoinRequestsController } from './join-requests.controller';
import { JoinRequestsService } from './join-requests.service';
import { UserServerClient } from './user-server.client';

@Module({
  controllers: [CompaniesController, JoinRequestsController],
  providers: [CompaniesService, JoinRequestsService, UserServerClient],
})
export class CompaniesModule {}
