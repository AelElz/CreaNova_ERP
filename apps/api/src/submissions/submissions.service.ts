import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReviewStatus, Role, SubmissionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { assetSelect, userMiniSelect } from '../common/selects';
import { AssetsService } from '../library/assets.service';
import { ActivityService } from '../activity/activity.service';
import { CreateSubmissionDto, ReviewDto } from './submissions.dto';

const feedInclude = {
  author: { select: userMiniSelect },
  reviewedBy: { select: userMiniSelect },
  project: { select: { id: true, name: true, slug: true, brand: true, driveFolderUrl: true } },
  assets: { select: assetSelect, orderBy: { createdAt: 'asc' } },
  _count: { select: { comments: true } },
} satisfies Prisma.SubmissionInclude;

@Injectable()
export class SubmissionsService {
  constructor(private prisma: PrismaService, private assets: AssetsService, private activity: ActivityService) {}

  async feed(opts: { cursor?: string; take?: number; projectId?: string; authorId?: string; type?: SubmissionType; review?: ReviewStatus }) {
    const take = Math.min(opts.take ?? 12, 50);
    const items = await this.prisma.submission.findMany({
      where: {
        ...(opts.projectId ? { projectId: opts.projectId } : {}),
        ...(opts.authorId ? { authorId: opts.authorId } : {}),
        ...(opts.type ? { type: opts.type } : {}),
        ...(opts.review ? { reviewStatus: opts.review } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      include: feedInclude,
    });
    const hasMore = items.length > take;
    const page = hasMore ? items.slice(0, take) : items;
    return { items: page, nextCursor: hasMore ? page[page.length - 1].id : null };
  }

  async get(id: string) {
    const s = await this.prisma.submission.findUnique({ where: { id }, include: feedInclude });
    if (!s) throw new NotFoundException('Delivery not found');
    return s;
  }

  async create(user: AuthUser, dto: CreateSubmissionDto, files: Express.Multer.File[]) {
    if (!files?.length && !dto.externalUrl) throw new BadRequestException('Attach at least one file or a link');
    const project = await this.prisma.project.findUnique({ where: { id: dto.projectId } });
    if (!project) throw new NotFoundException('Project not found');

    // Same title on the same project by the same person = a new version (v2, v3...)
    const previous = await this.prisma.submission.findFirst({
      where: { projectId: project.id, authorId: user.id, title: { equals: dto.title.trim(), mode: 'insensitive' } },
      orderBy: { version: 'desc' },
      select: { version: true },
    });

    const submission = await this.prisma.submission.create({
      data: {
        title: dto.title.trim(),
        note: dto.note,
        type: dto.type ?? SubmissionType.EDIT,
        externalUrl: dto.externalUrl,
        version: (previous?.version ?? 0) + 1,
        authorId: user.id,
        projectId: project.id,
      },
    });
    await this.assets.createFromUploads(user, files ?? [], { projectId: project.id, submissionId: submission.id });
    await this.prisma.projectMember.createMany({ data: [{ projectId: project.id, userId: user.id }], skipDuplicates: true });
    await this.prisma.project.update({ where: { id: project.id }, data: { updatedAt: new Date() } });
    await this.activity.record(user.id, 'submission.created', 'submission', submission.id, {
      title: submission.title, project: project.name, files: files?.length ?? 0,
    });
    return this.get(submission.id);
  }

  async review(user: AuthUser, id: string, dto: ReviewDto) {
    const s = await this.prisma.submission.update({
      where: { id },
      data: { reviewStatus: dto.status, reviewNote: dto.note ?? null, reviewedAt: new Date(), reviewedById: user.id },
      include: feedInclude,
    });
    await this.activity.record(user.id, 'submission.reviewed', 'submission', id, { status: dto.status });
    return s;
  }

  async remove(user: AuthUser, id: string) {
    const s = await this.prisma.submission.findUnique({ where: { id }, include: { assets: true } });
    if (!s) throw new NotFoundException();
    if (user.role !== Role.ADMIN && s.authorId !== user.id) throw new ForbiddenException();
    await this.assets.deleteMany(s.assets);
    await this.prisma.submission.delete({ where: { id } });
    await this.activity.record(user.id, 'submission.deleted', 'submission', id, { title: s.title });
    return { ok: true };
  }

  comments(id: string) {
    return this.prisma.comment.findMany({
      where: { submissionId: id },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: userMiniSelect } },
    });
  }

  async addComment(user: AuthUser, id: string, body: string) {
    const c = await this.prisma.comment.create({
      data: { body: body.trim(), authorId: user.id, submissionId: id },
      include: { author: { select: userMiniSelect } },
    });
    await this.activity.record(user.id, 'comment.created', 'submission', id);
    return c;
  }
}
