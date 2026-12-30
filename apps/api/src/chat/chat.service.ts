import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ChannelType, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators';
import { assetSelect, userMiniSelect } from '../common/selects';
import { unreadMessages } from '../common/unread-messages';
import { RealtimeService } from './realtime.service';

export const messageInclude = {
  author: { select: userMiniSelect },
  attachments: { select: assetSelect, orderBy: { createdAt: 'asc' } },
  reactions: { select: { emoji: true, userId: true } },
} satisfies Prisma.MessageInclude;

const MENTION = /@([a-z0-9._-]{3,30})/gi;

@Injectable()
export class ChatService implements OnModuleInit {
  private log = new Logger('Chat');
  constructor(
    private prisma: PrismaService,
    private rt: RealtimeService,
    private notifications: NotificationsService,
  ) {}

  /** Make sure #general exists, everyone is in it, and every project has its channel. */
  async onModuleInit() {
    try {
      let general = await this.prisma.channel.findFirst({ where: { type: ChannelType.PUBLIC, name: 'general' } });
      if (!general) {
        general = await this.prisma.channel.create({ data: { name: 'general', topic: 'Studio-wide chat — CreaNova & Roll Studio', type: ChannelType.PUBLIC } });
        this.log.log('Created #general');
      }
      const users = await this.prisma.user.findMany({ where: { isActive: true }, select: { id: true } });
      await this.prisma.channelMember.createMany({ data: users.map((u) => ({ channelId: general!.id, userId: u.id })), skipDuplicates: true });
      const projects = await this.prisma.project.findMany({ where: { channel: null, isPrivate: false }, select: { id: true } });
      for (const p of projects) await this.syncProjectChannel(p.id);
    } catch (e) {
      this.log.warn(`Default channels: ${(e as Error).message}`);
    }
  }

  /** One channel per project; its members follow the project team. A private project gets one when it is published. */
  async syncProjectChannel(projectId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, include: { members: true, channel: true } });
    if (!project || project.isPrivate) return;
    const channel =
      project.channel ??
      (await this.prisma.channel.create({ data: { name: project.name, topic: `Project chat · ${project.client ?? ''}`.trim(), type: ChannelType.PROJECT, projectId } }));
    if (project.channel && project.channel.name !== project.name) await this.prisma.channel.update({ where: { id: channel.id }, data: { name: project.name } });
    const ids = project.members.map((m) => m.userId);
    await this.prisma.channelMember.createMany({ data: ids.map((userId) => ({ channelId: channel.id, userId })), skipDuplicates: true });
    this.rt.joinRoom(ids, channel.id);
    return channel;
  }

  async joinGeneral(userId: string) {
    const general = await this.prisma.channel.findFirst({ where: { type: ChannelType.PUBLIC, name: 'general' } });
    if (general) await this.prisma.channelMember.createMany({ data: [{ channelId: general.id, userId }], skipDuplicates: true });
  }

  // ── access ─────────────────────────────────────────────────────────────
  async channelFor(user: AuthUser, channelId: string, opts: { write?: boolean } = {}) {
    const ch = await this.prisma.channel.findUnique({ where: { id: channelId }, include: { members: { where: { userId: user.id } } } });
    if (!ch) throw new NotFoundException('Conversation not found');
    const member = ch.members[0];
    if (!member) {
      if (ch.type === ChannelType.PUBLIC) {
        if (opts.write) await this.join(user, channelId);
        return ch;
      }
      if (ch.type === ChannelType.PROJECT && user.role === Role.ADMIN) return ch;
      throw new ForbiddenException('You are not in this conversation');
    }
    return ch;
  }

  onlineIds() {
    return this.rt.onlineIds();
  }

  // ── channels ───────────────────────────────────────────────────────────
  async myChannels(user: AuthUser) {
    const memberships = await this.prisma.channelMember.findMany({
      where: { userId: user.id, channel: { archived: false } },
      include: {
        channel: {
          include: {
            members: { include: { user: { select: userMiniSelect } } },
            project: { select: { id: true, slug: true, brand: true } },
            messages: { where: { parentId: null, deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 1, include: { author: { select: { id: true, name: true } } } },
          },
        },
      },
    });
    const unread = await this.prisma.$queryRaw<{ channelId: string; n: number; mentions: number }[]>`
      SELECT m."channelId", count(*)::int AS n,
        count(*) FILTER (WHERE m.body ILIKE ${'%@' + user.username + '%'})::int AS mentions
      FROM "Message" m JOIN "ChannelMember" cm ON cm."channelId" = m."channelId" AND cm."userId" = ${user.id}
      WHERE m."createdAt" > cm."lastReadAt" AND m."authorId" <> ${user.id} AND m."parentId" IS NULL AND m."deletedAt" IS NULL
      GROUP BY m."channelId"`;
    const unreadMap = new Map(unread.map((u) => [u.channelId, u]));
    const items = memberships.map(({ channel: c, muted, starred, lastReadAt }) => ({
      id: c.id,
      name: c.name,
      topic: c.topic,
      type: c.type,
      project: c.project,
      lastMessageAt: c.lastMessageAt,
      lastMessage: c.messages[0] ? { body: c.messages[0].body, author: c.messages[0].author.name, createdAt: c.messages[0].createdAt } : null,
      members: c.type === ChannelType.DIRECT ? c.members.map((m) => m.user) : undefined,
      memberCount: c.members.length,
      muted,
      starred,
      lastReadAt,
      unread: unreadMap.get(c.id)?.n ?? 0,
      mentions: unreadMap.get(c.id)?.mentions ?? 0,
    }));
    items.sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt));
    const joined = new Set(items.map((i) => i.id));
    const browse = await this.prisma.channel.findMany({
      where: { type: ChannelType.PUBLIC, archived: false, id: { notIn: Array.from(joined) } },
      select: { id: true, name: true, topic: true, _count: { select: { members: true } } },
    });
    return { channels: items, browse, online: await this.onlineIds() };
  }

  async channelDetail(user: AuthUser, id: string) {
    await this.channelFor(user, id);
    const c = await this.prisma.channel.findUniqueOrThrow({
      where: { id },
      include: {
        members: { include: { user: { select: userMiniSelect } }, orderBy: { joinedAt: 'asc' } },
        project: { select: { id: true, name: true, slug: true, brand: true, driveFolderUrl: true } },
        _count: { select: { messages: { where: { pinned: true, deletedAt: null } } } },
      },
    });
    const me = c.members.find((m) => m.userId === user.id);
    return {
      ...c,
      members: c.members.map((m) => m.user),
      pinnedCount: c._count.messages,
      isMember: !!me,
      muted: me?.muted ?? false,
      starred: me?.starred ?? false,
      online: await this.onlineIds(),
    };
  }

  async createChannel(user: AuthUser, dto: { name: string; topic?: string; type?: ChannelType; memberIds?: string[] }) {
    const type = dto.type === ChannelType.PRIVATE ? ChannelType.PRIVATE : ChannelType.PUBLIC;
    const name = dto.name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '').slice(0, 60);
    if (!name) throw new BadRequestException('Give the channel a name');
    const ids = Array.from(new Set([user.id, ...(dto.memberIds ?? [])]));
    const ch = await this.prisma.channel.create({
      data: { name, topic: dto.topic, type, createdById: user.id, members: { create: ids.map((userId) => ({ userId })) } },
    });
    await this.systemMessage(ch.id, user.id, `created #${name}`);
    this.rt.joinRoom(ids, ch.id);
    for (const id of ids) this.rt.toUser(id, 'channels:changed', { channelId: ch.id });
    if (type === ChannelType.PUBLIC) this.rt.toAll('channels:changed', { channelId: ch.id });
    return ch;
  }

  /** Find-or-create a direct conversation (1:1 or small group). */
  async openDirect(user: AuthUser, userIds: string[]) {
    const ids = Array.from(new Set([user.id, ...userIds])).sort();
    if (ids.length < 2) throw new BadRequestException('Pick at least one person');
    if (ids.length > 9) throw new BadRequestException('Group messages are limited to 9 people');
    const dmKey = ids.join(':');
    const existing = await this.prisma.channel.findUnique({ where: { dmKey } });
    if (existing) return existing;
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    const ch = await this.prisma.channel.create({
      data: { name: users.map((u) => u.name.split(' ')[0]).join(', '), type: ChannelType.DIRECT, dmKey, createdById: user.id, members: { create: ids.map((userId) => ({ userId })) } },
    });
    this.rt.joinRoom(ids, ch.id);
    for (const id of ids) this.rt.toUser(id, 'channels:changed', { channelId: ch.id });
    return ch;
  }

  async updateChannel(user: AuthUser, id: string, dto: { name?: string; topic?: string; archived?: boolean }) {
    const ch = await this.channelFor(user, id);
    if (ch.type === ChannelType.DIRECT || ch.type === ChannelType.PROJECT) {
      if (dto.name || dto.archived !== undefined) throw new BadRequestException('This conversation cannot be renamed or archived');
    }
    if (dto.archived !== undefined && user.role !== Role.ADMIN && ch.createdById !== user.id) throw new ForbiddenException();
    const updated = await this.prisma.channel.update({
      where: { id },
      data: { topic: dto.topic, archived: dto.archived, ...(dto.name ? { name: dto.name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 60) } : {}) },
    });
    if (dto.topic !== undefined) await this.systemMessage(id, user.id, `set the topic: ${dto.topic}`);
    this.rt.toChannel(id, 'channel:updated', { channelId: id });
    return updated;
  }

  async join(user: AuthUser, id: string) {
    const ch = await this.prisma.channel.findUnique({ where: { id } });
    if (!ch) throw new NotFoundException();
    if (ch.type !== ChannelType.PUBLIC) throw new ForbiddenException('Ask a member to add you');
    await this.prisma.channelMember.createMany({ data: [{ channelId: id, userId: user.id }], skipDuplicates: true });
    this.rt.joinRoom([user.id], id);
    await this.systemMessage(id, user.id, 'joined the channel');
    this.rt.toUser(user.id, 'channels:changed', { channelId: id });
    return { ok: true };
  }

  async leave(user: AuthUser, id: string) {
    const ch = await this.channelFor(user, id);
    if (ch.type === ChannelType.PROJECT) throw new BadRequestException('Project chats follow the project team');
    await this.prisma.channelMember.deleteMany({ where: { channelId: id, userId: user.id } });
    this.rt.leaveRoom([user.id], id);
    if (ch.type !== ChannelType.DIRECT) await this.systemMessage(id, user.id, 'left the channel');
    this.rt.toUser(user.id, 'channels:changed', { channelId: id });
    return { ok: true };
  }

  async addMembers(user: AuthUser, id: string, userIds: string[]) {
    const ch = await this.channelFor(user, id, { write: true });
    if (ch.type === ChannelType.DIRECT) throw new BadRequestException('Start a new group message instead');
    await this.prisma.channelMember.createMany({ data: userIds.map((userId) => ({ channelId: id, userId })), skipDuplicates: true });
    this.rt.joinRoom(userIds, id);
    const names = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { name: true } });
    await this.systemMessage(id, user.id, `added ${names.map((n) => n.name).join(', ')}`);
    for (const uid of userIds) this.rt.toUser(uid, 'channels:changed', { channelId: id });
    return { ok: true };
  }

  async setMemberPrefs(user: AuthUser, id: string, dto: { muted?: boolean; starred?: boolean }) {
    await this.prisma.channelMember.update({ where: { channelId_userId: { channelId: id, userId: user.id } }, data: dto });
    return { ok: true };
  }

  async markRead(user: AuthUser, id: string) {
    await this.prisma.channelMember.updateMany({ where: { channelId: id, userId: user.id }, data: { lastReadAt: new Date() } });
    this.rt.toUser(user.id, 'read', { channelId: id });
    return { ok: true };
  }

  async unreadTotal(user: AuthUser) {
    return { count: await unreadMessages(this.prisma, user.id) };
  }

  // ── messages ───────────────────────────────────────────────────────────
  async messages(user: AuthUser, channelId: string, before?: string, take = 50) {
    await this.channelFor(user, channelId);
    const rows = await this.prisma.message.findMany({
      where: { channelId, parentId: null, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100) + 1,
      include: messageInclude,
    });
    const hasMore = rows.length > take;
    return { items: rows.slice(0, take).reverse(), hasMore };
  }

  async thread(user: AuthUser, messageId: string) {
    const root = await this.prisma.message.findUnique({ where: { id: messageId }, include: messageInclude });
    if (!root) throw new NotFoundException();
    await this.channelFor(user, root.channelId);
    const replies = await this.prisma.message.findMany({ where: { parentId: messageId }, orderBy: { createdAt: 'asc' }, include: messageInclude });
    return { root, replies };
  }

  async send(user: AuthUser, channelId: string, dto: { body?: string; parentId?: string; attachmentIds?: string[]; meta?: Prisma.InputJsonValue }) {
    const ch = await this.channelFor(user, channelId, { write: true });
    if (ch.archived) throw new BadRequestException('This channel is archived');
    const body = (dto.body ?? '').trim();
    const ids = dto.attachmentIds ?? [];
    if (!body && !ids.length) throw new BadRequestException('Write something or attach a file');
    if (ids.length) {
      const owned = await this.prisma.asset.count({ where: { id: { in: ids }, ownerId: user.id, messageId: null } });
      if (owned !== ids.length) throw new BadRequestException('Some attachments are not yours or already sent');
    }
    if (dto.parentId) {
      const parent = await this.prisma.message.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.channelId !== channelId || parent.parentId) throw new BadRequestException('Invalid thread');
    }
    const msg = await this.prisma.message.create({
      data: { channelId, authorId: user.id, body, parentId: dto.parentId ?? null, meta: dto.meta, attachments: ids.length ? { connect: ids.map((id) => ({ id })) } : undefined },
      include: messageInclude,
    });
    if (ids.length) await this.prisma.asset.updateMany({ where: { id: { in: ids } }, data: { origin: 'chat' } });
    const now = new Date();
    if (dto.parentId) {
      const root = await this.prisma.message.update({ where: { id: dto.parentId }, data: { replyCount: { increment: 1 }, lastReplyAt: now }, include: messageInclude });
      this.rt.toChannel(channelId, 'message:updated', root);
    } else {
      await this.prisma.channel.update({ where: { id: channelId }, data: { lastMessageAt: now } });
    }
    await this.prisma.channelMember.updateMany({ where: { channelId, userId: user.id }, data: { lastReadAt: now } });
    this.rt.toChannel(channelId, 'message:new', msg);
    void this.notifyFor(user, ch, msg.id, body, !!dto.parentId, dto.parentId).catch((e) => this.log.warn(`Announcing message: ${(e as Error).message}`));
    return msg;
  }

  /**
   * Every message reaches the phones of everyone in the conversation, except those who muted it.
   * Being mentioned, or a reply in your thread, gets through a mute.
   */
  private async notifyFor(user: AuthUser, ch: { id: string; name: string; type: ChannelType }, messageId: string, body: string, isReply: boolean, parentId?: string) {
    const link = `/chat/${ch.id}${parentId ? `?thread=${parentId}` : `?m=${messageId}`}`;
    const members = await this.prisma.channelMember.findMany({ where: { channelId: ch.id }, select: { userId: true, muted: true, user: { select: { username: true } } } });
    const names = new Set(Array.from(body.matchAll(MENTION)).map((m) => m[1].toLowerCase()));
    const mentioned = new Set(members.filter((m) => names.has(m.user.username.toLowerCase())).map((m) => m.userId));
    // Anyone can read an open channel, so someone outside it can be called in. Nobody hears about a private one.
    if (ch.type === ChannelType.PUBLIC && names.size) {
      const users = await this.prisma.user.findMany({ where: { username: { in: Array.from(names) } }, select: { id: true } });
      for (const u of users) mentioned.add(u.id);
    }
    const inThread = new Set(isReply && parentId
      ? (await this.prisma.message.findMany({ where: { OR: [{ id: parentId }, { parentId }] }, select: { authorId: true }, distinct: ['authorId'] })).map((p) => p.authorId)
      : []);
    const present = new Set(members.map((m) => m.userId));
    const replied = members.filter((m) => inThread.has(m.userId) && !mentioned.has(m.userId)).map((m) => m.userId);
    const rest = members.filter((m) => !m.muted && !mentioned.has(m.userId) && !inThread.has(m.userId)).map((m) => m.userId);
    const where = ch.type === ChannelType.DIRECT ? (present.size > 2 ? ' in your group' : '') : ` in #${ch.name}`;
    const tell = (ids: string[], title: string) => this.notifications.alert(ids, { actorId: user.id, title, link });
    await tell(Array.from(mentioned), `${user.name} mentioned you${where}`);
    await tell(replied, `${user.name} replied in a thread${where}`);
    await tell(rest, where ? `${user.name} sent a message${where}` : `${user.name} sent you a message`);
  }

  async systemMessage(channelId: string, authorId: string, body: string) {
    const msg = await this.prisma.message.create({ data: { channelId, authorId, body, kind: 'SYSTEM' }, include: messageInclude });
    this.rt.toChannel(channelId, 'message:new', msg);
    return msg;
  }

  private async own(user: AuthUser, messageId: string, allowAdmin = false) {
    const m = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!m || m.deletedAt) throw new NotFoundException();
    if (m.authorId !== user.id && !(allowAdmin && user.role === Role.ADMIN)) throw new ForbiddenException();
    return m;
  }

  async edit(user: AuthUser, messageId: string, body: string) {
    const m = await this.own(user, messageId);
    if (m.kind !== 'TEXT') throw new BadRequestException('This message cannot be edited');
    const updated = await this.prisma.message.update({ where: { id: messageId }, data: { body: body.trim(), editedAt: new Date() }, include: messageInclude });
    this.rt.toChannel(m.channelId, 'message:updated', updated);
    return updated;
  }

  async remove(user: AuthUser, messageId: string) {
    const m = await this.own(user, messageId, true);
    const updated = await this.prisma.message.update({ where: { id: messageId }, data: { body: '', deletedAt: new Date(), pinned: false }, include: messageInclude });
    this.rt.toChannel(m.channelId, 'message:updated', updated);
    return { ok: true };
  }

  async react(user: AuthUser, messageId: string, emoji: string) {
    const m = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!m || m.deletedAt) throw new NotFoundException();
    await this.channelFor(user, m.channelId, { write: true });
    const existing = await this.prisma.messageReaction.findUnique({ where: { userId_messageId_emoji: { userId: user.id, messageId, emoji } } });
    if (existing) await this.prisma.messageReaction.delete({ where: { id: existing.id } });
    else await this.prisma.messageReaction.create({ data: { userId: user.id, messageId, emoji } });
    const updated = await this.prisma.message.findUniqueOrThrow({ where: { id: messageId }, include: messageInclude });
    this.rt.toChannel(m.channelId, 'message:updated', updated);
    return updated;
  }

  async pin(user: AuthUser, messageId: string) {
    const m = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!m || m.deletedAt) throw new NotFoundException();
    await this.channelFor(user, m.channelId, { write: true });
    const updated = await this.prisma.message.update({ where: { id: messageId }, data: { pinned: !m.pinned }, include: messageInclude });
    this.rt.toChannel(m.channelId, 'message:updated', updated);
    if (updated.pinned) await this.systemMessage(m.channelId, user.id, 'pinned a message');
    return updated;
  }

  async pins(user: AuthUser, channelId: string) {
    await this.channelFor(user, channelId);
    return this.prisma.message.findMany({ where: { channelId, pinned: true, deletedAt: null }, orderBy: { createdAt: 'desc' }, include: messageInclude });
  }

  async search(user: AuthUser, q: string) {
    const term = q.trim();
    if (term.length < 2) return [];
    return this.prisma.message.findMany({
      where: {
        deletedAt: null,
        kind: 'TEXT',
        body: { contains: term, mode: 'insensitive' },
        channel: { OR: [{ members: { some: { userId: user.id } } }, { type: ChannelType.PUBLIC }] },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { author: { select: userMiniSelect }, channel: { select: { id: true, name: true, type: true } } },
    });
  }

  async files(user: AuthUser, channelId: string) {
    await this.channelFor(user, channelId);
    return this.prisma.asset.findMany({
      where: { message: { channelId, deletedAt: null } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { ...assetSelect, owner: { select: { name: true } } },
    });
  }
}
