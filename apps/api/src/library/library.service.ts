import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { hiddenFrom, projectFor, visibleAsset } from '../common/project-access';
import { assetSelect, userMiniSelect } from '../common/selects';
import { AssetsService } from './assets.service';
import { ActivityService } from '../activity/activity.service';
import { JobsService } from '../jobs/jobs.service';
import { DriveService } from '../storage/drive.service';

@Injectable()
export class LibraryService {
  constructor(
    private prisma: PrismaService,
    private assets: AssetsService,
    private activity: ActivityService,
    private jobs: JobsService,
    private drive: DriveService,
  ) {}

  /** Members browse their own library; admins may browse anyone's (ownerId). */
  resolveOwner(user: AuthUser, ownerId?: string) {
    if (!ownerId || ownerId === user.id) return user.id;
    if (user.role !== Role.ADMIN) throw new ForbiddenException('You can only open your own library');
    return ownerId;
  }

  async browse(user: AuthUser, ownerId: string, folderId?: string, q?: string) {
    let folder = null;
    const breadcrumbs: { id: string; name: string }[] = [];
    if (folderId) {
      folder = await this.prisma.folder.findUnique({ where: { id: folderId } });
      if (!folder || folder.ownerId !== ownerId) throw new NotFoundException('Folder not found');
      let cur: { id: string; name: string; parentId: string | null } | null = folder;
      while (cur) {
        breadcrumbs.unshift({ id: cur.id, name: cur.name });
        cur = cur.parentId ? await this.prisma.folder.findUnique({ where: { id: cur.parentId }, select: { id: true, name: true, parentId: true } }) : null;
      }
    }
    const search = q?.trim();
    const [folders, assets, owner, usage] = await Promise.all([
      search
        ? Promise.resolve([])
        : this.prisma.folder.findMany({
            where: { ownerId, parentId: folderId ?? null },
            orderBy: { name: 'asc' },
            include: { _count: { select: { assets: true, children: true } }, project: { select: { id: true, name: true, slug: true, isPrivate: true, createdById: true } } },
          }).then((rows) => rows.map(({ project: p, ...f }) => ({ ...f, project: p && !hiddenFrom(user.id, p) ? { id: p.id, name: p.name, slug: p.slug } : null }))),
      this.prisma.asset.findMany({
        where: search
          ? { ownerId, submissionId: null, origin: 'library', name: { contains: search, mode: 'insensitive' } }
          : { ownerId, folderId: folderId ?? null, submissionId: null, origin: 'library' },
        orderBy: { createdAt: 'desc' },
        select: assetSelect,
        take: 500,
      }),
      this.prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: userMiniSelect }),
      this.prisma.asset.aggregate({ where: { ownerId }, _sum: { size: true }, _count: true }),
    ]);
    return { owner, folder, breadcrumbs, folders, assets, usage: { bytes: usage._sum.size ?? 0n, files: usage._count } };
  }

  async createFolder(user: AuthUser, name: string, parentId?: string, projectId?: string) {
    if (parentId) {
      const parent = await this.prisma.folder.findUnique({ where: { id: parentId } });
      if (!parent || parent.ownerId !== user.id) throw new NotFoundException('Parent folder not found');
    }
    if (projectId) await projectFor(this.prisma, user.id, projectId);
    const folder = await this.prisma.folder.create({ data: { name: name.trim(), ownerId: user.id, parentId: parentId ?? null, projectId: projectId ?? null } });
    await this.activity.record(user.id, 'folder.created', 'folder', folder.id, { name: folder.name });
    return folder;
  }

  private async ownedFolder(user: AuthUser, id: string) {
    const folder = await this.prisma.folder.findUnique({ where: { id } });
    if (!folder) throw new NotFoundException('Folder not found');
    if (folder.ownerId !== user.id && user.role !== Role.ADMIN) throw new ForbiddenException();
    return folder;
  }

  async renameFolder(user: AuthUser, id: string, name: string) {
    const folder = await this.ownedFolder(user, id);
    const updated = await this.prisma.folder.update({ where: { id }, data: { name: name.trim() } });
    if (folder.driveFolderId && this.drive.enabled) await this.drive.rename(folder.driveFolderId, name.trim()).catch(() => undefined);
    return updated;
  }

  /** Deletes the folder, its sub-folders and every file inside. */
  async deleteFolder(user: AuthUser, id: string) {
    const folder = await this.ownedFolder(user, id);
    const ids: string[] = [];
    const queue = [folder.id];
    while (queue.length) {
      const cur = queue.shift()!;
      ids.push(cur);
      const kids = await this.prisma.folder.findMany({ where: { parentId: cur }, select: { id: true } });
      queue.push(...kids.map((k) => k.id));
    }
    const assets = await this.prisma.asset.findMany({ where: { folderId: { in: ids } } });
    await this.assets.deleteMany(assets);
    await this.prisma.folder.delete({ where: { id } });
    if (folder.driveFolderId && this.drive.enabled) await this.jobs.trashOnDrive(folder.driveFolderId);
    await this.activity.record(user.id, 'folder.deleted', 'folder', id, { name: folder.name, files: assets.length });
    return { ok: true, deletedFiles: assets.length };
  }

  async updateAsset(user: AuthUser, id: string, data: { name?: string; folderId?: string | null }) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException();
    await this.assets.assertVisible(user, asset);
    if (!this.assets.canWrite(user, asset)) throw new ForbiddenException();
    if (data.folderId) {
      const f = await this.prisma.folder.findUnique({ where: { id: data.folderId } });
      if (!f || f.ownerId !== asset.ownerId) throw new NotFoundException('Folder not found');
    }
    const updated = await this.prisma.asset.update({ where: { id }, data, select: assetSelect });
    if (data.name && asset.driveFileId && this.drive.enabled) await this.drive.rename(asset.driveFileId, data.name).catch(() => undefined);
    return updated;
  }

  async deleteAsset(user: AuthUser, id: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException();
    await this.assets.assertVisible(user, asset);
    if (!this.assets.canWrite(user, asset)) throw new ForbiddenException();
    await this.assets.deleteMany([asset]);
    if (!(await this.assets.inPrivateProject(asset))) await this.activity.record(user.id, 'asset.deleted', 'asset', id, { name: asset.name });
    return { ok: true };
  }

  /** Latest uploads (feed sidebar / admin member page). */
  recent(user: AuthUser, ownerId?: string, take = 24) {
    const where = ownerId
      ? { ownerId: this.resolveOwner(user, ownerId) }
      : user.role === Role.ADMIN
        ? {}
        : { OR: [{ ownerId: user.id }, { submissionId: { not: null } }, { projectId: { not: null } }] };
    return this.prisma.asset.findMany({
      where: { AND: [where, visibleAsset(user.id)] },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
      select: { ...assetSelect, owner: { select: userMiniSelect }, project: { select: { id: true, name: true, slug: true } } },
    });
  }
}
