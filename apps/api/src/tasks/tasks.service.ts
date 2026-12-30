import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma, Role, TaskPriority, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EventsService } from '../events/events.service';
import { ActivityService } from '../activity/activity.service';
import { AuthUser } from '../common/decorators';
import { projectFor, visibleProject } from '../common/project-access';
import { userMiniSelect } from '../common/selects';

export const taskInclude = {
  project: { select: { id: true, name: true, slug: true, key: true, brand: true } },
  assignee: { select: userMiniSelect },
  creator: { select: userMiniSelect },
  _count: { select: { comments: true } },
} satisfies Prisma.TaskInclude;

const statusLabel: Record<TaskStatus, string> = {
  BACKLOG: 'Backlog', TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Done', CANCELED: 'Canceled',
};

@Injectable()
export class TasksService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private events: EventsService,
    private activity: ActivityService,
  ) {}

  /** Short project code for task ids: "Puma Running" → "PUM". */
  async projectKey(projectId: string) {
    const p = await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    if (p.key) return p.key;
    const words = p.name.normalize('NFKD').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
    const base = (words.length >= 3 ? words.map((w) => w[0]).join('') : (words[0] ?? 'PRJ')).slice(0, 3).toUpperCase().padEnd(3, 'X');
    let key = base;
    for (let i = 2; await this.prisma.project.findFirst({ where: { key, id: { not: projectId } } }); i++) key = `${base.slice(0, 2)}${i}`;
    await this.prisma.project.update({ where: { id: projectId }, data: { key } });
    return key;
  }

  /** The task, or "not found" when it sits in someone else's private project. */
  private async visible(user: AuthUser, id: string) {
    const t = await this.prisma.task.findFirst({ where: { id, project: visibleProject(user.id) }, include: { project: { select: { key: true, isPrivate: true } } } });
    if (!t) throw new NotFoundException('Task not found');
    return t;
  }

  /** Nobody else can open a private project, so nobody else can get a task in it. */
  private checkAssignee(user: AuthUser, project: { isPrivate: boolean }, assigneeId?: string | null) {
    if (project.isPrivate && assigneeId && assigneeId !== user.id) throw new BadRequestException('This project is only for you. Publish it to give tasks to others.');
  }

  list(user: AuthUser, f: { assignee?: string; projectId?: string; status?: string; q?: string; open?: string }) {
    const where: Prisma.TaskWhereInput = {
      project: visibleProject(user.id),
      ...(f.projectId ? { projectId: f.projectId } : {}),
      ...(f.assignee === 'me' ? { assigneeId: user.id } : f.assignee === 'none' ? { assigneeId: null } : f.assignee ? { assigneeId: f.assignee } : {}),
      ...(f.status ? { status: { in: f.status.split(',') as TaskStatus[] } } : {}),
      ...(f.open === '1' ? { status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELED] } } : {}),
      ...(f.q ? { title: { contains: f.q, mode: 'insensitive' } } : {}),
    };
    return this.prisma.task.findMany({ where, include: taskInclude, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], take: 500 });
  }

  async get(user: AuthUser, id: string) {
    const t = await this.prisma.task.findFirst({
      where: { id, project: visibleProject(user.id) },
      include: { ...taskInclude, comments: { orderBy: { createdAt: 'asc' }, include: { author: { select: userMiniSelect } } } },
    });
    if (!t) throw new NotFoundException('Task not found');
    const submission = t.submissionId
      ? await this.prisma.submission.findUnique({ where: { id: t.submissionId, projectId: t.projectId }, select: { id: true, title: true, version: true, reviewStatus: true } })
      : null;
    return { ...t, submission };
  }

  async create(user: AuthUser, dto: { projectId: string; title: string; description?: string; status?: TaskStatus; priority?: TaskPriority; assigneeId?: string | null; dueDate?: string | null }) {
    this.checkAssignee(user, await projectFor(this.prisma, user.id, dto.projectId), dto.assigneeId);
    const key = await this.projectKey(dto.projectId);
    const project = await this.prisma.project.update({ where: { id: dto.projectId }, data: { taskCounter: { increment: 1 } } });
    const min = await this.prisma.task.aggregate({ where: { projectId: dto.projectId, status: dto.status ?? TaskStatus.TODO }, _min: { sortOrder: true } });
    const task = await this.prisma.task.create({
      data: {
        number: project.taskCounter,
        projectId: dto.projectId,
        title: dto.title.trim(),
        description: dto.description,
        status: dto.status ?? TaskStatus.TODO,
        priority: dto.priority ?? TaskPriority.NONE,
        assigneeId: dto.assigneeId ?? null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        creatorId: user.id,
        sortOrder: (min._min.sortOrder ?? 1000) - 1000,
      },
      include: taskInclude,
    });
    if (!project.isPrivate) await this.activity.record(user.id, 'task.created', 'task', task.id, { title: task.title, id: `${key}-${task.number}` });
    if (task.assigneeId) await this.notifyAssigned(user, task.assigneeId, task.id, `${key}-${task.number}`, task.title);
    this.events.broadcast({ type: 'tasks' });
    return task;
  }

  private notifyAssigned(user: AuthUser, assigneeId: string, taskId: string, ident: string, title: string) {
    return this.notifications.notify([assigneeId], {
      type: NotificationType.TASK_ASSIGNED, actorId: user.id, title: `${user.name} assigned you ${ident}`, body: title, link: `/tasks/${taskId}`,
    });
  }

  async update(user: AuthUser, id: string, dto: Partial<{ title: string; description: string | null; status: TaskStatus; priority: TaskPriority; assigneeId: string | null; dueDate: string | null; sortOrder: number; submissionId: string | null; projectId: string }>) {
    const before = await this.visible(user, id);
    this.checkAssignee(user, before.project, dto.assigneeId);
    if (dto.submissionId !== undefined && dto.submissionId !== before.submissionId) {
      if (user.role !== Role.ADMIN && before.assigneeId !== user.id && before.creatorId !== user.id) {
        throw new ForbiddenException('Only the task assignee, creator or an admin can change the linked delivery');
      }
      if (dto.submissionId !== null) {
        const delivery = await this.prisma.submission.findUnique({
          where: { id: dto.submissionId, projectId: before.projectId }, select: { id: true },
        });
        if (!delivery) throw new NotFoundException('Delivery not found in this project');
      }
    }
    const data: Prisma.TaskUncheckedUpdateInput = { ...dto } as Prisma.TaskUncheckedUpdateInput;
    if (dto.dueDate !== undefined) data.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    if (dto.status && dto.status !== before.status) data.completedAt = dto.status === TaskStatus.DONE ? new Date() : null;
    delete (data as Record<string, unknown>).projectId;
    const t = await this.prisma.task.update({ where: { id }, data, include: taskInclude });
    const ident = `${t.project.key ?? 'TSK'}-${t.number}`;
    if (dto.assigneeId && dto.assigneeId !== before.assigneeId) await this.notifyAssigned(user, dto.assigneeId, id, ident, t.title);
    if (dto.status && dto.status !== before.status) {
      if (!before.project.isPrivate) await this.activity.record(user.id, 'task.status', 'task', id, { id: ident, status: dto.status });
      await this.notifications.notify([t.creatorId, ...(t.assigneeId ? [t.assigneeId] : [])], {
        type: NotificationType.TASK_STATUS, actorId: user.id, title: `${user.name} moved ${ident} to ${statusLabel[dto.status]}`, body: t.title, link: `/tasks/${id}`,
      });
    }
    this.events.broadcast({ type: 'tasks' });
    return t;
  }

  async remove(user: AuthUser, id: string) {
    const t = await this.visible(user, id);
    if (user.role !== Role.ADMIN && t.creatorId !== user.id) throw new ForbiddenException('Only the creator or an admin can delete a task');
    await this.prisma.task.delete({ where: { id } });
    this.events.broadcast({ type: 'tasks' });
    return { ok: true };
  }

  async comment(user: AuthUser, id: string, body: string) {
    const t = await this.visible(user, id);
    const c = await this.prisma.taskComment.create({ data: { taskId: id, authorId: user.id, body: body.trim() }, include: { author: { select: userMiniSelect } } });
    await this.notifications.notify([t.creatorId, ...(t.assigneeId ? [t.assigneeId] : [])], {
      type: NotificationType.TASK_COMMENT, actorId: user.id, title: `${user.name} commented on ${t.project.key ?? 'TSK'}-${t.number}`, body: c.body.slice(0, 140), link: `/tasks/${id}`,
    });
    this.events.broadcast({ type: 'tasks' });
    return c;
  }

  /** Everything with a date between from and to (tasks + project deadlines). */
  async calendar(user: AuthUser, from: string, to: string, mine?: boolean) {
    const range = { gte: new Date(from), lte: new Date(to) };
    const [tasks, projects] = await Promise.all([
      this.prisma.task.findMany({ where: { dueDate: range, project: visibleProject(user.id), ...(mine ? { assigneeId: user.id } : {}) }, include: taskInclude, orderBy: { dueDate: 'asc' } }),
      this.prisma.project.findMany({ where: { dueDate: range, ...visibleProject(user.id) }, select: { id: true, name: true, slug: true, dueDate: true, brand: true, status: true } }),
    ]);
    return { tasks, projects };
  }
}
