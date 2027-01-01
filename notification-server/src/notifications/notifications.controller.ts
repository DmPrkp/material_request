import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';

import { CurrentUser, Public } from '~/auth/decorators';
import type { AuthUser } from '~/auth/auth-user';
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
  list(@CurrentUser() user: AuthUser) {
    return this.notificationsService.list(user.id);
  }

  @Post('subscription')
  @HttpCode(HttpStatus.NO_CONTENT)
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: CreateSubscriptionDto): Promise<void> {
    return this.notificationsService.subscribe(user.id, dto);
  }

  @Delete('subscription')
  @HttpCode(HttpStatus.NO_CONTENT)
  unsubscribe(@CurrentUser() user: AuthUser, @Body() dto: RemoveSubscriptionDto): Promise<void> {
    return this.notificationsService.unsubscribe(user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  softDelete(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.notificationsService.softDelete(user.id, id);
  }
}
