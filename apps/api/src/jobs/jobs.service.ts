import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DRIVE_QUEUE, MEDIA_QUEUE, REPORTS_QUEUE } from './queues';

/** Producer side: everything slow (thumbnails, Drive uploads, reports) runs in the background. */
@Injectable()
export class JobsService implements OnModuleInit {
  constructor(
    @InjectQueue(MEDIA_QUEUE) private media: Queue,
    @InjectQueue(DRIVE_QUEUE) private drive: Queue,
    @InjectQueue(REPORTS_QUEUE) private reports: Queue,
  ) {}

  async onModuleInit() {
    // Nightly per-member statistics (00:05, Casablanca time)
    await this.reports.upsertJobScheduler(
      'daily-stats-nightly',
      { pattern: '5 0 * * *', tz: process.env.APP_TIMEZONE ?? 'Africa/Casablanca' },
      { name: 'daily-stats', data: { daysBack: 2 } },
    );
    // Remove uploads that were started but never finished (older than 2 days)
    await this.reports.upsertJobScheduler('cleanup-uploads', { pattern: '30 3 * * *' }, { name: 'cleanup-uploads', data: {} });
  }

  processAsset(assetId: string) {
    return this.media.add('process', { assetId }, { jobId: `process-${assetId}` });
  }
  syncToDrive(assetId: string) {
    return this.drive.add('sync', { assetId }, { jobId: `sync-${assetId}`, attempts: 5 });
  }
  trashOnDrive(fileId: string) {
    return this.drive.add('trash', { fileId });
  }
  ensureProjectFolder(projectId: string) {
    return this.drive.add('project-folder', { projectId });
  }
  dailyStats(daysBack = 1) {
    return this.reports.add('daily-stats', { daysBack });
  }
}
