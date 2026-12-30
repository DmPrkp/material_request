import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';

import { AuthGuard } from '~/auth/auth.guard';
import type { AuthUser } from '~/auth/auth-user';
import { CurrentUser } from '~/auth/current-user.decorator';

import { ConversationChatDto, MessagesQueryDto } from './conversations.dto';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
@UseGuards(AuthGuard)
export class ConversationsController {
  constructor(private readonly service: ConversationsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser) {
    return this.service.create(user);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }

  @Get(':id/messages')
  messages(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.messages(id, user, query);
  }

  @Post(':id/chat')
  chat(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConversationChatDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.chat(id, user, dto);
  }
}
