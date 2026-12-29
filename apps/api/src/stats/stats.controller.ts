import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators';
import { StatsService } from './stats.service';
import { JobsService } from '../jobs/jobs.service';

@Controller('stats')
export class StatsController {
  constructor(private stats: StatsService, private jobs: JobsService) {}

  @Roles(Role.ADMIN)
  @Get('overview')
  overview() {
    return this.stats.overview();
  }

  /** Space left on the drive that holds the uploaded files. */
  @Roles(Role.ADMIN)
  @Get('storage')
  storage() {
    return this.stats.storage();
  }

  @Get('member/:userId')
  member(@Param('userId') userId: string) {
    return this.stats.member(userId);
  }

  @Roles(Role.ADMIN)
  @Get('activity')
  activity(@Query('take') take?: string, @Query('userId') userId?: string) {
    return this.stats.activity(take ? parseInt(take, 10) : 40, userId);
  }

  @Roles(Role.ADMIN)
  @Get('daily')
  daily(@Query('from') from: string, @Query('to') to: string) {
    const today = new Date().toISOString().slice(0, 10);
    return this.stats.daily(from ?? today, to ?? today);
  }

  /** Re-compute the DailyStat history in the background (BullMQ). */
  @Roles(Role.ADMIN)
  @Post('refresh')
  async refresh(@Query('days') days?: string) {
    const job = await this.jobs.dailyStats(days ? parseInt(days, 10) : 30);
    return { queued: true, jobId: job.id };
  }
}
