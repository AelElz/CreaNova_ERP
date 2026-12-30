import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma, ReviewStatus, Role, SubmissionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { projectFor, visibleProject } from '../common/project-access';
import { assetSelect, userMiniSelect } from '../common/selects';
import { AssetsService } from '../library/assets.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EventsService } from '../events/events.service';
import { ChatService } from '../chat/chat.service';
import { CommentDto, CreateSubmissionDto, ReviewDto } from './submissions.dto';

const feedInclude = {
  author: { select: userMiniSelect },
  reviewedBy: { select: userMiniSelect },
  project: { select: { id: true, name: true, slug: true, brand: true, driveFolderUrl: true } },
  assets: { select: assetSelect, orderBy: { createdAt: 'asc' } },
  reactions: { select: { emoji: true, userId: true } },
  _count: { select: { comments: true } },
} satisfies Prisma.SubmissionInclude;

const emojiChar: Record<string, string> = { fire: '🔥', heart: '❤️', clap: '👏', eyes: '👀' };

function tc(sec?: number | null) {
  if (sec == null) return '';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

@Injectable()
export class SubmissionsService {
  constructor(
    private prisma: PrismaService,
    private assets: AssetsService,
    private activity: ActivityService,
    private notifications: NotificationsService,
    private events: EventsService,
    private chat: ChatService,
  ) {}

  /** The delivery, or "not found" when it sits in someone else's private project. */
  private async visible(user: AuthUser, id: string) {
    const s = await this.prisma.submission.findFirst({ where: { id, project: visibleProject(user.id) }, include: { project: { select: { isPrivate: true } } } });
    if (!s) throw new NotFoundException('Delivery not found');
    return s;
  }

  async feed(user: AuthUser, opts: { cursor?: string; take?: number; projectId?: string; authorId?: string; type?: SubmissionType; review?: ReviewStatus }) {
    const take = Math.min(opts.take ?? 12, 50);
    const items = await this.prisma.submission.findMany({
      where: {
        project: visibleProject(user.id),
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

  async get(user: AuthUser, id: string) {
    const s = await this.prisma.submission.findFirst({ where: { id, project: visibleProject(user.id) }, include: feedInclude });
    if (!s) throw new NotFoundException('Delivery not found');
    const linkedTasks = await this.prisma.task.findMany({
      where: { submissionId: id, projectId: s.projectId },
      select: { id: true, title: true, number: true, project: { select: { key: true } } },
      orderBy: { number: 'asc' },
    });
    return { ...s, linkedTasks };
  }

  /** Every version of the same deliverable (same project + author + title). */
  async versions(user: AuthUser, id: string) {
    const s = await this.visible(user, id);
    return this.prisma.submission.findMany({
      where: { projectId: s.projectId, authorId: s.authorId, title: { equals: s.title, mode: 'insensitive' } },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, createdAt: true, reviewStatus: true, assets: { select: assetSelect, orderBy: { createdAt: 'asc' } } },
    });
  }

  async create(user: AuthUser, dto: CreateSubmissionDto, files: Express.Multer.File[]) {
    if (!files?.length && !dto.externalUrl && !dto.fileCount) throw new BadRequestException('Attach at least one file or a link');
    const project = await projectFor(this.prisma, user.id, dto.projectId);

    const submission = await this.prisma.$transaction(async (tx) => {
      // Same title on the same project by the same person = a new version (v2, v3...)
      const previous = await tx.submission.findFirst({
        where: { projectId: project.id, authorId: user.id, title: { equals: dto.title.trim(), mode: 'insensitive' } },
        orderBy: { version: 'desc' },
        select: { version: true },
      });

      const submission = await tx.submission.create({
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
      if (dto.taskId) {
        // Compare the link seen by the editor so two open composers cannot replace each other's work.
        const linked = await tx.task.updateMany({
          where: {
            id: dto.taskId, projectId: project.id, submissionId: dto.previousDeliveryId ?? null,
            status: { notIn: ['DONE', 'CANCELED'] },
            ...(user.role === Role.ADMIN ? {} : { OR: [{ assigneeId: user.id }, { creatorId: user.id }] }),
          },
          data: { submissionId: submission.id, status: 'IN_REVIEW', completedAt: null },
        });
        if (!linked.count) throw new ConflictException('The task changed or cannot accept this delivery. Reopen the task to check its project, assignee and latest delivery.');
      }
      return submission;
    });
    if (files?.length) await this.assets.createFromUploads(user, files, { projectId: project.id, submissionId: submission.id });
    await this.prisma.projectMember.createMany({ data: [{ projectId: project.id, userId: user.id }], skipDuplicates: true });
    await this.prisma.project.update({ where: { id: project.id }, data: { updatedAt: new Date() } });
    if (dto.taskId) this.events.broadcast({ type: 'tasks' });
    this.events.broadcast({ type: 'feed', submissionId: submission.id });
    if (project.isPrivate) return this.get(user, submission.id);
    await this.activity.record(user.id, 'submission.created', 'submission', submission.id, {
      title: submission.title, project: project.name, files: files?.length || dto.fileCount || 0,
    });

    // Tell the project team + every admin (managers want to see each delivery)
    const members = await this.prisma.projectMember.findMany({ where: { projectId: project.id }, select: { userId: true } });
    const admins = await this.prisma.user.findMany({ where: { role: Role.ADMIN, isActive: true }, select: { id: true } });
    await this.notifications.notify([...members.map((m) => m.userId), ...admins.map((a) => a.id)], {
      type: NotificationType.DELIVERY_NEW,
      actorId: user.id,
      title: `${user.name} delivered “${submission.title}”${submission.version > 1 ? ` v${submission.version}` : ''}`,
      body: project.name,
      link: `/deliveries/${submission.id}`,
    });
    const channel = await this.chat.syncProjectChannel(project.id);
    if (channel) {
      await this.prisma.message.create({ data: { channelId: channel.id, authorId: user.id, kind: 'DELIVERY', body: submission.title, meta: { submissionId: submission.id, version: submission.version, type: submission.type } } })
        .then(() => this.prisma.channel.update({ where: { id: channel.id }, data: { lastMessageAt: new Date() } }))
        .catch(() => undefined);
    }
    return this.get(user, submission.id);
  }

  async review(user: AuthUser, id: string, dto: ReviewDto) {
    const { project } = await this.visible(user, id);
    const s = await this.prisma.submission.update({
      where: { id },
      data: { reviewStatus: dto.status, reviewNote: dto.note ?? null, reviewedAt: new Date(), reviewedById: user.id },
      include: feedInclude,
    });
    if (!project.isPrivate) await this.activity.record(user.id, 'submission.reviewed', 'submission', id, { status: dto.status });
    if (dto.status !== ReviewStatus.PENDING) {
      const approved = dto.status === ReviewStatus.APPROVED;
      await this.notifications.notify([s.authorId], {
        type: approved ? NotificationType.REVIEW_APPROVED : NotificationType.REVIEW_CHANGES,
        actorId: user.id,
        title: approved ? `${user.name} approved “${s.title}”` : `${user.name} requested changes on “${s.title}”`,
        body: dto.note ?? undefined,
        link: `/deliveries/${id}`,
      });
    }
    this.events.broadcast({ type: 'feed', submissionId: id });
    return s;
  }

  async remove(user: AuthUser, id: string) {
    const s = await this.visible(user, id);
    if (user.role !== Role.ADMIN && s.authorId !== user.id) throw new ForbiddenException();
    await this.assets.deleteMany(await this.prisma.asset.findMany({ where: { submissionId: id } }));
    const [unlinked] = await this.prisma.$transaction([
      this.prisma.task.updateMany({ where: { submissionId: id }, data: { submissionId: null } }),
      this.prisma.submission.delete({ where: { id } }),
    ]);
    if (unlinked.count) this.events.broadcast({ type: 'tasks' });
    if (!s.project.isPrivate) await this.activity.record(user.id, 'submission.deleted', 'submission', id, { title: s.title });
    this.events.broadcast({ type: 'feed' });
    return { ok: true };
  }

  async comments(user: AuthUser, id: string) {
    await this.visible(user, id);
    return this.prisma.comment.findMany({
      where: { submissionId: id },
      orderBy: [{ createdAt: 'asc' }],
      include: { author: { select: userMiniSelect } },
    });
  }

  async addComment(user: AuthUser, id: string, dto: CommentDto) {
    const s = await this.visible(user, id);
    if (dto.assetId) {
      const a = await this.prisma.asset.findUnique({ where: { id: dto.assetId } });
      if (!a || a.submissionId !== id) throw new BadRequestException('That file is not part of this delivery');
    }
    const c = await this.prisma.comment.create({
      data: { body: dto.body.trim(), authorId: user.id, submissionId: id, assetId: dto.assetId ?? null, timecodeSec: dto.timecodeSec ?? null },
      include: { author: { select: userMiniSelect } },
    });
    if (!s.project.isPrivate) await this.activity.record(user.id, 'comment.created', 'submission', id);
    const others = await this.prisma.comment.findMany({ where: { submissionId: id }, select: { authorId: true }, distinct: ['authorId'] });
    await this.notifications.notify([s.authorId, ...others.map((o) => o.authorId)], {
      type: NotificationType.COMMENT,
      actorId: user.id,
      title: `${user.name} commented on “${s.title}”${dto.timecodeSec != null ? ` at ${tc(dto.timecodeSec)}` : ''}`,
      body: c.body.slice(0, 140),
      link: `/deliveries/${id}${dto.timecodeSec != null ? `?t=${Math.floor(dto.timecodeSec)}` : ''}`,
    });
    this.events.broadcast({ type: 'feed', submissionId: id });
    return c;
  }

  async resolveComment(user: AuthUser, submissionId: string, commentId: string, resolved: boolean) {
    await this.visible(user, submissionId);
    const c = await this.prisma.comment.findUnique({ where: { id: commentId }, include: { submission: { select: { authorId: true } } } });
    if (!c || c.submissionId !== submissionId) throw new NotFoundException();
    if (user.role !== Role.ADMIN && user.id !== c.authorId && user.id !== c.submission.authorId) throw new ForbiddenException();
    const updated = await this.prisma.comment.update({ where: { id: commentId }, data: { resolved }, include: { author: { select: userMiniSelect } } });
    this.events.broadcast({ type: 'feed', submissionId });
    return updated;
  }

  async deleteComment(user: AuthUser, submissionId: string, commentId: string) {
    await this.visible(user, submissionId);
    const c = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!c || c.submissionId !== submissionId) throw new NotFoundException();
    if (user.role !== Role.ADMIN && user.id !== c.authorId) throw new ForbiddenException();
    await this.prisma.comment.delete({ where: { id: commentId } });
    this.events.broadcast({ type: 'feed', submissionId });
    return { ok: true };
  }

  /** Toggle a reaction (🔥 ❤️ 👏 👀). */
  async react(user: AuthUser, id: string, emoji: string) {
    const s = await this.visible(user, id);
    const existing = await this.prisma.reaction.findUnique({ where: { userId_submissionId_emoji: { userId: user.id, submissionId: id, emoji } } });
    if (existing) {
      await this.prisma.reaction.delete({ where: { id: existing.id } });
    } else {
      await this.prisma.reaction.create({ data: { userId: user.id, submissionId: id, emoji } });
      await this.notifications.notify([s.authorId], {
        type: NotificationType.REACTION,
        actorId: user.id,
        title: `${user.name} reacted ${emojiChar[emoji] ?? ''} to “${s.title}”`,
        link: `/deliveries/${id}`,
      });
    }
    this.events.broadcast({ type: 'feed', submissionId: id });
    return this.prisma.reaction.findMany({ where: { submissionId: id }, select: { emoji: true, userId: true } });
  }
}
