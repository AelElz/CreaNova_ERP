import { Controller, Get, Query } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { visibleAsset, visibleProject } from '../common/project-access';
import { assetSelect, userMiniSelect } from '../common/selects';

/** ⌘K — one box to find projects, deliveries, people and files. */
@Controller('search')
export class SearchController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async search(@CurrentUser() me: AuthUser, @Query('q') q = '') {
    const term = q.trim();
    if (term.length < 2) return { projects: [], deliveries: [], members: [], files: [] };
    const has = { contains: term, mode: 'insensitive' as const };
    const fileScope: Prisma.AssetWhereInput =
      me.role === Role.ADMIN ? {} : { OR: [{ ownerId: me.id }, { submissionId: { not: null } }, { projectId: { not: null } }] };

    const [projects, deliveries, members, files] = await Promise.all([
      this.prisma.project.findMany({
        where: { AND: visibleProject(me.id), OR: [{ name: has }, { client: has }] },
        take: 5,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, name: true, slug: true, client: true, brand: true, status: true },
      }),
      this.prisma.submission.findMany({
        where: { project: visibleProject(me.id), OR: [{ title: has }, { note: has }] },
        take: 6,
        orderBy: { createdAt: 'desc' },
        select: { id: true, title: true, version: true, createdAt: true, author: { select: userMiniSelect }, project: { select: { name: true, slug: true } } },
      }),
      this.prisma.user.findMany({
        where: { isActive: true, OR: [{ name: has }, { username: has }, { jobTitle: has }] },
        take: 5,
        select: userMiniSelect,
      }),
      this.prisma.asset.findMany({
        where: { AND: [fileScope, visibleAsset(me.id), { name: has }] },
        take: 6,
        orderBy: { createdAt: 'desc' },
        select: { ...assetSelect, owner: { select: { name: true, username: true } } },
      }),
    ]);
    return { projects, deliveries, members, files };
  }
}
