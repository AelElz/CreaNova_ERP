import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser, @Query('take') take?: string) {
    return this.notifications.list(me.id, take ? parseInt(take, 10) : 30);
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
