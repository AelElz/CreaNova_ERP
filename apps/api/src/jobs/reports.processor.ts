import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { REPORTS_QUEUE } from './queues';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

/** Rolls up per-member daily numbers into DailyStat (history that stays fast to query). */
@Processor(REPORTS_QUEUE)
export class ReportsProcessor extends WorkerHost {
  private log = new Logger('ReportsJob');
  constructor(private prisma: PrismaService, private storage: StorageService) {
    super();
  }

  async process(job: Job<{ daysBack?: number }>) {
    if (job.name === 'cleanup-uploads') {
      const stale = await this.prisma.uploadSession.findMany({ where: { updatedAt: { lt: new Date(Date.now() - 2 * 86400_000) } } });
      for (const s of stale) await this.storage.removeLocal(s.tmpKey);
      await this.prisma.uploadSession.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
      this.log.log(`Removed ${stale.length} abandoned upload(s)`);
      return;
    }
    const tz = process.env.APP_TIMEZONE ?? 'Africa/Casablanca';
    const daysBack = Math.max(1, Math.min(job.data.daysBack ?? 1, 400));
    await this.prisma.$executeRaw`
      INSERT INTO "DailyStat" ("id", "userId", "day", "submissions", "videos", "images", "documents", "bytes")
      SELECT md5(u.id || d.day::text), u.id, d.day,
        (SELECT count(*) FROM "Submission" s WHERE s."authorId" = u.id
           AND (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date = d.day)::int,
        (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = u.id AND a.kind = 'VIDEO'
           AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date = d.day)::int,
        (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = u.id AND a.kind = 'IMAGE'
           AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date = d.day)::int,
        (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = u.id AND a.kind = 'DOCUMENT'
           AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date = d.day)::int,
        (SELECT coalesce(sum(a.size), 0) FROM "Asset" a WHERE a."ownerId" = u.id
           AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date = d.day)::bigint
      FROM "User" u
      CROSS JOIN (
        SELECT generate_series((now() AT TIME ZONE ${tz})::date - (${daysBack}::int - 1), (now() AT TIME ZONE ${tz})::date, interval '1 day')::date AS day
      ) d
      ON CONFLICT ("userId", "day") DO UPDATE SET
        submissions = EXCLUDED.submissions, videos = EXCLUDED.videos, images = EXCLUDED.images,
        documents = EXCLUDED.documents, bytes = EXCLUDED.bytes`;
    this.log.log(`Daily stats refreshed for the last ${daysBack} day(s)`);
  }
}
