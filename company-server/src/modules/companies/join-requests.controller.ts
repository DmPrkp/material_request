import { Controller, Delete, Get, Headers, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';

import { CurrentUser } from '~/auth/current-user.decorator';
import type { AuthUser } from '~/auth/auth-user';
import { JoinRequestsService, localeFromHeader } from './join-requests.service';

@Controller('join-requests')
export class JoinRequestsController {
  constructor(private readonly service: JoinRequestsService) {}

  /** Заявки, которые я могу решить как принимающий (или как админ). */
  @Get('incoming')
  incoming(@CurrentUser() user: AuthUser) {
    return this.service.incoming(user);
  }

  /** Мои поданные заявки на вступление в любые компании. */
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.service.mine(user);
  }

  @Post(':requestId/approve')
  approve(
    @Param('requestId', ParseIntPipe) requestId: number,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.service.approve(requestId, user, localeFromHeader(acceptLanguage));
  }

  @Post(':requestId/reject')
  reject(
    @Param('requestId', ParseIntPipe) requestId: number,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.service.reject(requestId, user, localeFromHeader(acceptLanguage));
  }

  /** Отмена своей заявки заявителем. */
  @Delete(':requestId')
  @HttpCode(204)
  cancel(@Param('requestId', ParseIntPipe) requestId: number, @CurrentUser() user: AuthUser) {
    return this.service.cancel(requestId, user);
  }
}
