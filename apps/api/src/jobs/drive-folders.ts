import { Injectable } from '@nestjs/common';
import { Brand } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DriveService } from '../storage/drive.service';

/**
 * One predictable Drive layout, so nobody has to "create another folder somewhere":
 *
 *   <Root>/
 *     Projects/<Brand> — <Project>/<Member name>/   ← files delivered for a project
 *     Members/<Member name>/<library folders...>/   ← personal footage & documents, and files of private projects
 */
@Injectable()
export class DriveFolders {
  constructor(private prisma: PrismaService, private drive: DriveService) {}

  private brandLabel(b: Brand) {
    return b === Brand.ROLL_STUDIO ? 'Roll Studio' : 'CreaNova';
  }

  async projectFolder(projectId: string): Promise<string> {
    const p = await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    if (p.driveFolderId) return p.driveFolderId;
    const projects = await this.drive.ensureFolder('Projects', this.drive.rootId);
    const id = await this.drive.ensureFolder(`${this.brandLabel(p.brand)} — ${p.name}`, projects);
    await this.prisma.project.update({
      where: { id: projectId },
      data: { driveFolderId: id, driveFolderUrl: this.drive.folderUrl(id) },
    });
    return id;
  }

  async memberFolder(userId: string): Promise<string> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (u.driveFolderId) return u.driveFolderId;
    const members = await this.drive.ensureFolder('Members', this.drive.rootId);
    const id = await this.drive.ensureFolder(u.name, members);
    await this.prisma.user.update({ where: { id: userId }, data: { driveFolderId: id } });
    return id;
  }

  async libraryFolder(folderId: string): Promise<string> {
    const f = await this.prisma.folder.findUniqueOrThrow({ where: { id: folderId } });
    if (f.driveFolderId) return f.driveFolderId;
    const parent = f.parentId ? await this.libraryFolder(f.parentId) : await this.memberFolder(f.ownerId);
    const id = await this.drive.ensureFolder(f.name, parent);
    await this.prisma.folder.update({ where: { id: folderId }, data: { driveFolderId: id } });
    return id;
  }

  /** Decide where an asset goes in Drive. */
  async parentForAsset(asset: { ownerId: string; projectId: string | null; folderId: string | null }): Promise<string> {
    if (asset.folderId) return this.libraryFolder(asset.folderId);
    const project = asset.projectId ? await this.prisma.project.findUnique({ where: { id: asset.projectId }, select: { isPrivate: true } }) : null;
    if (asset.projectId && !project?.isPrivate) {
      const owner = await this.prisma.user.findUniqueOrThrow({ where: { id: asset.ownerId } });
      return this.drive.ensureFolder(owner.name, await this.projectFolder(asset.projectId));
    }
    return this.memberFolder(asset.ownerId);
  }
}
