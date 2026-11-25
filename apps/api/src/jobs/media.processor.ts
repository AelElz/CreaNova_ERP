import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { AssetKind, AssetStatus } from '@prisma/client';
import { execFile } from 'child_process';
import { promisify } from 'util';
import sharp from 'sharp';
import { MEDIA_QUEUE } from './queues';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { DriveService } from '../storage/drive.service';
import { JobsService } from './jobs.service';
import { EventsService } from '../events/events.service';

const run = promisify(execFile);

/** Thumbnails + video metadata (ffmpeg / ffprobe), then hands over to Drive sync. */
@Processor(MEDIA_QUEUE, { concurrency: 2 })
export class MediaProcessor extends WorkerHost {
  private log = new Logger('MediaJob');

  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private drive: DriveService,
    private jobs: JobsService,
    private events: EventsService,
  ) {
    super();
  }

  async process(job: Job<{ assetId: string }>) {
    const asset = await this.prisma.asset.findUnique({ where: { id: job.data.assetId } });
    if (!asset || !asset.storageKey) return;
    const file = this.storage.abs(asset.storageKey);
    const thumbKey = this.storage.thumbKey(asset.id);
    const update: Record<string, unknown> = {};

    try {
      if (asset.kind === AssetKind.IMAGE) {
        const img = sharp(file, { failOn: 'none' }).rotate();
        const meta = await img.metadata();
        await img.resize(720, 720, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(this.storage.abs(thumbKey));
        Object.assign(update, { thumbnailKey: thumbKey, width: meta.width, height: meta.height });
      } else if (asset.kind === AssetKind.VIDEO) {
        const ffprobe = process.env.FFPROBE_PATH ?? 'ffprobe';
        const ffmpeg = process.env.FFMPEG_PATH ?? 'ffmpeg';
        const { stdout } = await run(ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', file]);
        const info = JSON.parse(stdout);
        const v = (info.streams ?? []).find((s: { codec_type: string }) => s.codec_type === 'video');
        const duration = parseFloat(info.format?.duration ?? '0') || null;
        const at = duration && duration > 2 ? Math.min(duration * 0.2, 5) : 0;
        await run(ffmpeg, ['-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '4', this.storage.abs(thumbKey)]);
        Object.assign(update, { thumbnailKey: thumbKey, durationSec: duration, width: v?.width ?? null, height: v?.height ?? null });
      }
    } catch (e) {
      // A missing preview must never block the delivery itself
      this.log.warn(`Preview failed for ${asset.name}: ${(e as Error).message.split('\n')[0]}`);
    }

    const goesToDrive = this.drive.enabled;
    await this.prisma.asset.update({
      where: { id: asset.id },
      data: { ...update, status: goesToDrive ? AssetStatus.PROCESSING : AssetStatus.READY },
    });
    if (goesToDrive) await this.jobs.syncToDrive(asset.id);
    else this.events.broadcast({ type: 'asset', assetId: asset.id, status: 'READY' });
  }
}
