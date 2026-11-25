import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { AssetStatus, StorageDriver } from '@prisma/client';
import { DRIVE_QUEUE } from './queues';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { DriveService } from '../storage/drive.service';
import { DriveFolders } from './drive-folders';
import { EventsService } from '../events/events.service';

@Processor(DRIVE_QUEUE, { concurrency: 2 })
export class DriveProcessor extends WorkerHost {
  private log = new Logger('DriveJob');

  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private drive: DriveService,
    private folders: DriveFolders,
    private events: EventsService,
  ) {
    super();
  }

  async process(job: Job) {
    switch (job.name) {
      case 'sync':
        return this.sync(job.data.assetId);
      case 'trash':
        return this.drive.trash(job.data.fileId);
      case 'project-folder':
        return this.folders.projectFolder(job.data.projectId);
    }
  }

  private async sync(assetId: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset || asset.driveFileId || !asset.storageKey) return;
    const parent = await this.folders.parentForAsset(asset);
    const { id, webViewLink } = await this.drive.uploadFile(this.storage.abs(asset.storageKey), asset.name, asset.mimeType, parent);
    const deleteLocal = process.env.GDRIVE_DELETE_LOCAL_AFTER_SYNC !== 'false';
    await this.prisma.asset.update({
      where: { id: assetId },
      data: {
        driveFileId: id,
        driveUrl: webViewLink,
        driver: StorageDriver.GDRIVE,
        status: AssetStatus.READY,
        error: null,
        ...(deleteLocal ? { storageKey: null } : {}),
      },
    });
    if (deleteLocal) await this.storage.removeLocal(asset.storageKey);
    this.log.log(`Synced "${asset.name}" to Drive`);
    this.events.broadcast({ type: 'asset', assetId, status: 'READY' });
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job, err: Error) {
    this.log.error(`${job.name} failed (attempt ${job.attemptsMade}): ${err.message}`);
    if (job.name === 'sync' && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      // Keep the local copy; the file is still usable inside the hub.
      await this.prisma.asset
        .update({ where: { id: job.data.assetId }, data: { status: AssetStatus.READY, error: `Drive sync failed: ${err.message}` } })
        .catch(() => undefined);
    }
  }
}
