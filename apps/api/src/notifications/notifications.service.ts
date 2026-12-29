import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from '../events/events.service';
import { userMiniSelect } from '../common/selects';

@Injectable()
export class NotificationsService {
  private log = new Logger('Notifications');
  constructor(private prisma: PrismaService, private events: EventsService) {}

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
      }
    } catch (e) {
      this.log.warn(`notify failed: ${(e as Error).message}`);
    }
  }

  /** Newest first. `cursor` = the last one already shown: answers the ones before it. */
  list(userId: string, take = 30, { cursor, unread }: { cursor?: string; unread?: boolean } = {}) {
    return this.prisma.notification.findMany({
      where: { recipientId: userId, ...(unread ? { readAt: null } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: Math.min(Math.max(take, 1), 100),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { actor: { select: userMiniSelect } },
    });
  }

  unread(userId: string) {
    return this.prisma.notification.count({ where: { recipientId: userId, readAt: null } });
  }

  markRead(userId: string, id?: string) {
    return this.prisma.notification.updateMany({
      where: { recipientId: userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
  }
}
