import { NotFoundException } from '@nestjs/common';
import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * A private project exists only for the person who created it: admins do not see it either.
 * Every query that reads projects, or things inside them, goes through one of these filters.
 */
export const visibleProject = (userId: string) => ({ OR: [{ isPrivate: false }, { createdById: userId }] }) satisfies Prisma.ProjectWhereInput;

/** Files outside a project keep their own rules; files inside a private one follow the project. */
export const visibleAsset = (userId: string) =>
  ({ OR: [{ projectId: null }, { ownerId: userId }, { project: visibleProject(userId) }] }) satisfies Prisma.AssetWhereInput;

export const hiddenFrom = (userId: string, p?: { isPrivate: boolean; createdById: string } | null) => !!p?.isPrivate && p.createdById !== userId;

/** The project, or "not found": someone else's private project must look as if it did not exist. */
export async function projectFor(db: Pick<PrismaClient, 'project'>, userId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, ...visibleProject(userId) } });
  if (!p) throw new NotFoundException('Project not found');
  return p;
}
