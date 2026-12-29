import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser, @Query('take') take?: string, @Query('cursor') cursor?: string, @Query('unread') unread?: string) {
    return this.notifications.list(me.id, Number(take) || 30, { cursor, unread: unread === '1' });
  }

  @Get('unread-count')
  async unread(@CurrentUser() me: AuthUser) {
    return { count: await this.notifications.unread(me.id) };
  }

  @Post('read-all')
  @HttpCode(200)
  async readAll(@CurrentUser() me: AuthUser) {
    await this.notifications.markRead(me.id);
    return { ok: true };
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    await this.notifications.markRead(me.id, id);
    return { ok: true };
  }
}
