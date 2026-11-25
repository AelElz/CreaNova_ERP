import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { DRIVE_QUEUE, MEDIA_QUEUE, REPORTS_QUEUE } from './queues';
import { JobsService } from './jobs.service';
import { MediaProcessor } from './media.processor';
import { DriveProcessor } from './drive.processor';
import { ReportsProcessor } from './reports.processor';
import { DriveFolders } from './drive-folders';

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: MEDIA_QUEUE }, { name: DRIVE_QUEUE }, { name: REPORTS_QUEUE })],
  providers: [JobsService, MediaProcessor, DriveProcessor, ReportsProcessor, DriveFolders],
  exports: [JobsService, DriveFolders],
})
export class JobsModule {}
