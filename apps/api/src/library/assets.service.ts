import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Asset, AssetStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { JobsService } from '../jobs/jobs.service';
import { ActivityService } from '../activity/activity.service';
import { AuthUser } from '../common/decorators';
import { hiddenFrom } from '../common/project-access';
import { assetSelect } from '../common/selects';
import { kindFromMime } from '../common/util';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AssetsService {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private jobs: JobsService,
    private activity: ActivityService,
    private redis: RedisService,
  ) {}

  /**
   * Who can open a file:
   *  - its owner, any admin
   *  - everyone in the team when it is part of a delivery or attached to a project
   * Personal library files stay private to the owner (+ admins).
   * Files in a private project are checked first, in assertVisible: not even admins open those.
   */
  canRead(user: AuthUser, a: Pick<Asset, 'ownerId' | 'submissionId' | 'projectId' | 'origin'>) {
    return user.role === Role.ADMIN || a.ownerId === user.id || !!a.submissionId || !!a.projectId || a.origin === 'portfolio';
  }

  private projectOf(a: Pick<Asset, 'projectId'>) {
    return a.projectId ? this.prisma.project.findUnique({ where: { id: a.projectId }, select: { isPrivate: true, createdById: true } }) : null;
  }

  async inPrivateProject(a: Pick<Asset, 'projectId'>) {
    return !!(await this.projectOf(a))?.isPrivate;
  }

  async assertVisible(user: AuthUser, a: Pick<Asset, 'projectId'>) {
    if (hiddenFrom(user.id, await this.projectOf(a))) throw new NotFoundException('File not found');
  }

  /** Chat files: readable by everyone in the conversation (or anyone for public channels). */
  private async canReadChat(user: AuthUser, messageId: string) {
    const m = await this.prisma.message.findUnique({ where: { id: messageId }, select: { channel: { select: { type: true, members: { where: { userId: user.id }, select: { userId: true } } } } } });
    return !!m && (m.channel.type === 'PUBLIC' || m.channel.members.length > 0);
  }

  canWrite(user: AuthUser, a: Pick<Asset, 'ownerId'>) {
    return user.role === Role.ADMIN || a.ownerId === user.id;
  }

  async getReadable(user: AuthUser, id: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('File not found');
    if (asset.messageId && asset.ownerId !== user.id) {
      if (!(await this.canReadChat(user, asset.messageId))) throw new ForbiddenException();
      return asset;
    }
    await this.assertVisible(user, asset);
    if (!this.canRead(user, asset)) throw new ForbiddenException();
    return asset;
  }

  async createFromUploads(
    user: AuthUser,
    files: Express.Multer.File[],
    target: { folderId?: string | null; projectId?: string | null; submissionId?: string | null; origin?: string },
  ) {
    const created = [];
    for (const f of files) {
      const asset = await this.prisma.asset.create({
        data: {
          name: f.originalname,
          mimeType: f.mimetype || 'application/octet-stream',
          size: BigInt(f.size),
          kind: kindFromMime(f.mimetype, f.originalname),
          status: AssetStatus.PROCESSING,
          storageKey: this.storage.rel(f.path),
          ownerId: user.id,
          folderId: target.folderId ?? null,
          projectId: target.projectId ?? null,
          submissionId: target.submissionId ?? null,
          origin: target.origin ?? (target.submissionId ? 'delivery' : 'library'),
        },
        select: assetSelect,
      });
      await this.jobs.processAsset(asset.id);
      created.push(asset);
    }
    if (created.length && !(await this.inPrivateProject({ projectId: target.projectId ?? null }))) {
      await this.activity.record(user.id, 'asset.uploaded', target.submissionId ? 'submission' : 'folder',
        target.submissionId ?? target.folderId ?? undefined, { count: created.length, names: created.slice(0, 5).map((a) => a.name) });
    }
    return created;
  }

  /** Remove files from disk / Drive and delete the rows. */
  async deleteMany(assets: Asset[]) {
    for (const a of assets) {
      await this.storage.removeLocal(a.storageKey);
      await this.storage.removeLocal(a.thumbnailKey);
      if (a.driveFileId) await this.jobs.trashOnDrive(a.driveFileId);
    }
    if (assets.length) await this.prisma.asset.deleteMany({ where: { id: { in: assets.map((a) => a.id) } } });
    await this.redis.invalidate('stats:');
  }
}
