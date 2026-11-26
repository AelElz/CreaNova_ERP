import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Brand, NotificationType, Prisma, ProjectStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { slugify } from '../common/util';
import { assetSelect, userMiniSelect } from '../common/selects';
import { NotificationsService } from '../notifications/notifications.service';
import { ChatService } from '../chat/chat.service';
import { JobsService } from '../jobs/jobs.service';
import { DriveService } from '../storage/drive.service';
import { ActivityService } from '../activity/activity.service';
import { CreateProjectDto, UpdateProjectDto } from './projects.dto';

function driveIdFromUrl(url?: string | null) {
  if (!url) return null;
  const m = /folders\/([a-zA-Z0-9_-]{10,})/.exec(url) ?? /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(url);
  return m?.[1] ?? null;
}

@Injectable()
export class ProjectsService {
  constructor(
    private prisma: PrismaService,
    private jobs: JobsService,
    private drive: DriveService,
    private activity: ActivityService,
    private notifications: NotificationsService,
    private chat: ChatService,
  ) {}

  /** Every file delivered to the project (Files tab). */
  assets(projectId: string) {
    return this.prisma.asset.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { ...assetSelect, owner: { select: userMiniSelect } },
    });
  }

  private async announceMembers(actor: AuthUser, projectId: string, name: string, userIds: string[]) {
    await this.notifications.notify(userIds, {
      type: NotificationType.MENTION_PROJECT,
      actorId: actor.id,
      title: `${actor.name} added you to “${name}”`,
      link: `/projects/${(await this.prisma.project.findUnique({ where: { id: projectId }, select: { slug: true } }))?.slug ?? ''}`,
    });
  }

  async list(q?: string, status?: ProjectStatus, brand?: Brand) {
    const where: Prisma.ProjectWhereInput = {
      ...(status ? { status } : { status: { not: ProjectStatus.ARCHIVED } }),
      ...(brand ? { brand } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { client: { contains: q, mode: 'insensitive' } }] } : {}),
    };
    const projects = await this.prisma.project.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        members: { include: { user: { select: userMiniSelect } } },
        _count: { select: { submissions: true, assets: true } },
        submissions: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true, author: { select: userMiniSelect } } },
        assets: { where: { thumbnailKey: { not: null } }, orderBy: { createdAt: 'desc' }, take: 1, select: { id: true } },
      },
    });
    return projects.map(({ submissions, assets, members, ...p }) => ({
      ...p,
      members: members.map((m) => m.user),
      lastDelivery: submissions[0] ?? null,
      coverAssetId: p.coverAssetId ?? assets[0]?.id ?? null,
    }));
  }

  async bySlug(slug: string) {
    const p = await this.prisma.project.findUnique({
      where: { slug },
      include: {
        members: { include: { user: { select: userMiniSelect } } },
        createdBy: { select: userMiniSelect },
        _count: { select: { submissions: true, assets: true } },
      },
    });
    if (!p) throw new NotFoundException('Project not found');
    const contributors = await this.prisma.submission.groupBy({ by: ['authorId'], where: { projectId: p.id }, _count: true });
    return { ...p, members: p.members.map((m) => m.user), contributors };
  }

  private async uniqueSlug(name: string) {
    const base = slugify(name);
    let slug = base;
    for (let i = 2; await this.prisma.project.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
    return slug;
  }

  async create(user: AuthUser, dto: CreateProjectDto) {
    const driveFolderId = driveIdFromUrl(dto.driveFolderUrl);
    const memberIds = Array.from(new Set([user.id, ...(dto.memberIds ?? [])]));
    const project = await this.prisma.project.create({
      data: {
        name: dto.name.trim(),
        slug: await this.uniqueSlug(dto.name),
        client: dto.client,
        description: dto.description,
        brand: dto.brand,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        driveFolderId,
        driveFolderUrl: driveFolderId ? dto.driveFolderUrl : null,
        createdById: user.id,
        members: { create: memberIds.map((userId) => ({ userId })) },
      },
    });
    if (!driveFolderId && this.drive.enabled) await this.jobs.ensureProjectFolder(project.id);
    await this.announceMembers(user, project.id, project.name, memberIds);
    await this.chat.syncProjectChannel(project.id);
    await this.activity.record(user.id, 'project.created', 'project', project.id, { name: project.name });
    return project;
  }

  async update(user: AuthUser, id: string, dto: UpdateProjectDto) {
    const p = await this.prisma.project.findUnique({ where: { id } });
    if (!p) throw new NotFoundException();
    if (user.role !== Role.ADMIN && p.createdById !== user.id) throw new ForbiddenException('Only the project creator or an admin can edit it');
    const { memberIds, driveFolderUrl, dueDate, ...rest } = dto;
    const data: Prisma.ProjectUpdateInput = { ...rest };
    if (dueDate !== undefined) data.dueDate = dueDate ? new Date(dueDate) : null;
    if (driveFolderUrl !== undefined) {
      const fid = driveIdFromUrl(driveFolderUrl);
      data.driveFolderId = fid;
      data.driveFolderUrl = fid ? driveFolderUrl : null;
    }
    if (memberIds) {
      const before = new Set((await this.prisma.projectMember.findMany({ where: { projectId: id } })).map((m) => m.userId));
      await this.announceMembers(user, id, p.name, memberIds.filter((m) => !before.has(m)));
      await this.prisma.projectMember.deleteMany({ where: { projectId: id, userId: { notIn: memberIds } } });
      await this.prisma.projectMember.createMany({ data: memberIds.map((userId) => ({ projectId: id, userId })), skipDuplicates: true });
    }
    const updated = await this.prisma.project.update({ where: { id }, data });
    await this.chat.syncProjectChannel(id);
    await this.activity.record(user.id, 'project.updated', 'project', id, { name: updated.name, status: updated.status });
    return updated;
  }
}
