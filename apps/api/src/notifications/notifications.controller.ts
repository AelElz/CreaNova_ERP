import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, Matches, MaxLength } from 'class-validator';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { NotificationsService } from './notifications.service';
import { PushDeviceDto, PushEndpointDto } from './push.dto';
import { PushService } from './push.service';

class PageDto {
  @IsString() @MaxLength(300) @Matches(/^\/[^?#]+$/) path: string;
}

@Controller('notifications')
export class NotificationsController {
  constructor(private notifications: NotificationsService, private push: PushService) {}

  @Get()
  list(@CurrentUser() me: AuthUser, @Query('take') take?: string, @Query('cursor') cursor?: string, @Query('unread') unread?: string) {
    return this.notifications.list(me.id, Number(take) || 30, { cursor, unread: unread === '1' });
  }

  @Get('unread-count')
  unread(@CurrentUser() me: AuthUser) {
    return this.notifications.unread(me.id);
  }

  @Get('news')
  news(@CurrentUser() me: AuthUser, @Query('since') since?: string) {
    const at = new Date(Number(since));
    return this.notifications.news(me.id, since && !Number.isNaN(at.getTime()) ? at : undefined);
  }

  @Post('page-opened')
  @HttpCode(200)
  pageOpened(@CurrentUser() me: AuthUser, @Body() dto: PageDto) {
    return this.notifications.pageOpened(me.id, dto.path);
  }

  @Post('read-all')
  @HttpCode(200)
  async readAll(@CurrentUser() me: AuthUser) {
    await this.notifications.markRead(me.id);
    return { ok: true };
  }

  // ── Notifications on this device while the hub is closed ──────────────
  @Get('push')
  pushKey() {
    return { publicKey: this.push.publicKey };
  }

  @Post('push/devices')
  @HttpCode(200)
  pushRegister(@CurrentUser() me: AuthUser, @Body() dto: PushDeviceDto) {
    return this.push.register(me.id, dto);
  }

  @Post('push/devices/remove')
  @HttpCode(200)
  async pushRemove(@CurrentUser() me: AuthUser, @Body() dto: PushEndpointDto) {
    await this.push.remove(me.id, dto.endpoint);
    return { ok: true };
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('push/test')
  @HttpCode(200)
  async pushTest(@CurrentUser() me: AuthUser) {
    return { sent: await this.push.send(me.id, { title: 'Notifications work on this device', link: '/inbox' }) };
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    await this.notifications.markRead(me.id, id);
    return { ok: true };
  }
}
