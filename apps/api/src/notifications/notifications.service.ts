import { Injectable, Logger } from '@nestjs/common';
import { NotificationType, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from '../events/events.service';
import { userMiniSelect } from '../common/selects';
import { unreadMessages } from '../common/unread-messages';
import { CHAT_TYPES, PushService } from './push.service';

/** What the Projects and Tasks pages show themselves: opening the page is seeing the news. */
const PROJECTS: NotificationType[] = ['PROJECT_NEW', 'MENTION_PROJECT'];
const TASKS: NotificationType[] = ['TASK_ASSIGNED'];

@Injectable()
export class NotificationsService {
  private log = new Logger('Notifications');
  constructor(private prisma: PrismaService, private events: EventsService, private push: PushService) {}

  /** Notify several people at once. The actor never notifies themself. */
  async notify(
    recipientIds: string[],
    data: { type: NotificationType; actorId?: string; title: string; body?: string; link?: string },
  ) {
    const ids = Array.from(new Set(recipientIds)).filter((id) => id && id !== data.actorId);
    if (!ids.length) return;
    try {
      const active = await this.prisma.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true } });
      for (const { id } of active) {
        const n = await this.prisma.notification.create({ data: { ...data, recipientId: id } });
        this.events.emit(id, { type: 'notification', id: n.id, title: n.title });
        void this.push.send(id, n); // phones: slow or broken push services must not hold anything up
      }
    } catch (e) {
      this.log.warn(`notify failed: ${(e as Error).message}`);
    }
  }

  /** A chat message or call: on their phones and on screen at once, but not in the bell. */
  async alert(recipientIds: string[], data: { actorId: string; title: string; link: string }) {
    const ids = Array.from(new Set(recipientIds)).filter((id) => id !== data.actorId);
    if (!ids.length) return;
    try {
      const active = await this.prisma.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true } });
      for (const { id } of active) {
        this.events.emit(id, { type: 'message', title: data.title, link: data.link });
        void this.push.send(id, data);
      }
    } catch (e) {
      this.log.warn(`alert failed: ${(e as Error).message}`);
    }
  }

  /** Something every admin should know, such as a new sign-up request. */
  async notifyAdmins(data: { type: NotificationType; title: string; body?: string; link?: string }) {
    const admins = await this.prisma.user.findMany({ where: { role: Role.ADMIN, isActive: true }, select: { id: true } });
    await this.notify(admins.map((a) => a.id), data);
  }

  /** Newest first. `cursor` = the last one already shown: answers the ones before it. */
  list(userId: string, take = 30, { cursor, unread }: { cursor?: string; unread?: boolean } = {}) {
    return this.prisma.notification.findMany({
      where: { recipientId: userId, type: { notIn: CHAT_TYPES }, ...(unread ? { readAt: null } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: Math.min(Math.max(take, 1), 100),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { actor: { select: userMiniSelect } },
    });
  }

  /** How many are unread, and how many of those are about projects and tasks. */
  async unread(userId: string, since?: Date) {
    const rows = await this.prisma.notification.groupBy({
      by: ['type'], _count: true,
      where: { recipientId: userId, readAt: null, type: { notIn: CHAT_TYPES }, ...(since ? { createdAt: { gt: since } } : {}) },
    });
    const sum = (types?: NotificationType[]) => rows.reduce((n, r) => (!types || types.includes(r.type) ? n + r._count : n), 0);
    return { count: sum(), projects: sum(PROJECTS), tasks: sum(TASKS) };
  }

  /** What came in while someone was away. */
  async news(userId: string, since?: Date) {
    const [{ count, projects, tasks }, messages] = await Promise.all([this.unread(userId, since), unreadMessages(this.prisma, userId, since)]);
    return { projects, tasks, messages, other: count - projects - tasks };
  }

  /** Someone opened a page: whatever pointed there is no longer news. */
  async pageOpened(userId: string, path: string) {
    const about: Prisma.NotificationWhereInput = path === '/projects' ? { type: { in: PROJECTS } } : path === '/tasks' ? { type: { in: TASKS } }
      : { OR: [{ link: path }, { link: { startsWith: `${path}?` } }] };
    return this.prisma.notification.updateMany({ where: { recipientId: userId, readAt: null, ...about }, data: { readAt: new Date() } });
  }

  markRead(userId: string, id?: string) {
    return this.prisma.notification.updateMany({
      where: { recipientId: userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
  }
}
