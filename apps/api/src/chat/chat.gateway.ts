import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChannelType, NotificationType } from '@prisma/client';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { RealtimeService } from './realtime.service';

type SocketUser = { id: string; name: string; username: string; avatarKey: string | null };

function readCookie(header: string | undefined, name: string) {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/**
 * Real-time chat transport (Socket.IO):
 *  - rooms: user:<id> (all tabs of a person), channel:<id> (everyone in a conversation)
 *  - presence (online/offline), typing indicators
 *  - WebRTC signaling for voice/video calls inside a channel
 */
@WebSocketGateway({ path: '/socket.io' })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private log = new Logger('ChatGateway');

  constructor(private jwt: JwtService, private prisma: PrismaService, private redis: RedisService, private rt: RealtimeService, private notifications: NotificationsService) {}

  afterInit(server: Server) {
    this.rt.server = server;
  }

  async handleConnection(socket: Socket) {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        readCookie(socket.handshake.headers.cookie, process.env.COOKIE_NAME ?? 'cnh_session');
      if (!token) throw new Error('no token');
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      const user = await this.prisma.user.findUnique({ where: { id: sub }, select: { id: true, name: true, username: true, avatarKey: true, isActive: true } });
      if (!user || !user.isActive) throw new Error('inactive');
      socket.data.user = { id: user.id, name: user.name, username: user.username, avatarKey: user.avatarKey } satisfies SocketUser;
      await socket.join(`user:${user.id}`);
      const memberships = await this.prisma.channelMember.findMany({ where: { userId: user.id }, select: { channelId: true } });
      await socket.join(memberships.map((m) => `channel:${m.channelId}`));
      this.server.emit('presence', { userId: user.id, online: true });
      socket.emit('presence:all', await this.rt.onlineIds());
    } catch {
      socket.emit('auth_error');
      socket.disconnect(true);
    }
  }

  async handleDisconnect(socket: Socket) {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) return;
    // leave any call this socket was in
    try {
      for (const room of socket.data.calls ?? []) await this.leaveCall(socket, room);
    } catch (e) {
      this.log.warn(`Leaving call: ${(e as Error).message}`); // e.g. Redis already closed during shutdown
    }
    // Other tabs may still be open.
    if (!(await this.rt.isOnline(user.id))) this.server.emit('presence', { userId: user.id, online: false });
  }

  /** Socket may still be loading its rooms right after connecting — fall back to the database. */
  private async inChannel(socket: Socket, channelId: string) {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) return false;
    if (socket.rooms.has(`channel:${channelId}`)) return true;
    const m = await this.prisma.channelMember.findUnique({ where: { channelId_userId: { channelId, userId: user.id } } });
    if (!m) return false;
    await socket.join(`channel:${channelId}`);
    return true;
  }

  @SubscribeMessage('typing')
  async typing(@ConnectedSocket() socket: Socket, @MessageBody() body: { channelId: string; threadId?: string }) {
    const user = socket.data.user as SocketUser;
    if (!(await this.inChannel(socket, body.channelId))) return;
    socket.to(`channel:${body.channelId}`).emit('typing', { channelId: body.channelId, threadId: body.threadId ?? null, userId: user.id, name: user.name });
  }

  // ── Calls (WebRTC mesh; media flows browser↔browser, the server only relays signaling) ──
  private callKey = (channelId: string) => `call:${channelId}`;

  private async participants(channelId: string) {
    const raw = await this.redis.client.hgetall(this.callKey(channelId));
    return Object.values(raw).map((v) => JSON.parse(v));
  }

  @SubscribeMessage('call:join')
  async callJoin(@ConnectedSocket() socket: Socket, @MessageBody() body: { channelId: string; video?: boolean }) {
    const user = socket.data.user as SocketUser;
    if (!(await this.inChannel(socket, body.channelId))) return { ok: false, error: 'Not in this conversation' };
    const existing = await this.participants(body.channelId);
    if (existing.length >= 8) return { ok: false, error: 'Call is full (8 people max)' };
    await this.redis.client.hset(this.callKey(body.channelId), socket.id, JSON.stringify({ socketId: socket.id, ...user, video: !!body.video }));
    socket.data.calls = Array.from(new Set([...(socket.data.calls ?? []), body.channelId]));
    const list = await this.participants(body.channelId);
    this.server.to(`channel:${body.channelId}`).emit('call:participants', { channelId: body.channelId, participants: list });
    if (!existing.length) void this.announceCall(user, body.channelId).catch((e) => this.log.warn(`Announcing call: ${(e as Error).message}`));
    return { ok: true, peers: existing.map((p) => p.socketId) };
  }

  /** First person in: tell the others, at most once a minute. Not for open channels, where a call is for whoever is around. */
  private async announceCall(user: SocketUser, channelId: string) {
    const ch = await this.prisma.channel.findUnique({ where: { id: channelId }, select: { name: true, type: true, members: { where: { muted: false }, select: { userId: true } } } });
    if (!ch || ch.type === ChannelType.PUBLIC) return;
    if (!(await this.redis.client.set(`call:announced:${channelId}`, '1', 'EX', 60, 'NX'))) return;
    await this.notifications.notify(ch.members.map((m) => m.userId), {
      type: NotificationType.CALL,
      actorId: user.id,
      title: ch.type === ChannelType.DIRECT ? `${user.name} is calling` : `${user.name} started a call in ${ch.name}`,
      link: `/chat/${channelId}`,
    });
  }

  @SubscribeMessage('call:signal')
  callSignal(@ConnectedSocket() socket: Socket, @MessageBody() body: { to: string; channelId: string; data: unknown }) {
    if (!socket.data.user) return;
    this.server.to(body.to).emit('call:signal', { from: socket.id, user: socket.data.user, channelId: body.channelId, data: body.data });
  }

  @SubscribeMessage('call:leave')
  async callLeaveMsg(@ConnectedSocket() socket: Socket, @MessageBody() body: { channelId: string }) {
    await this.leaveCall(socket, body.channelId);
  }

  @SubscribeMessage('call:state')
  async callState(@ConnectedSocket() socket: Socket, @MessageBody() body: { channelId: string; muted?: boolean; video?: boolean }) {
    const raw = await this.redis.client.hget(this.callKey(body.channelId), socket.id);
    if (!raw) return;
    await this.redis.client.hset(this.callKey(body.channelId), socket.id, JSON.stringify({ ...JSON.parse(raw), muted: !!body.muted, video: !!body.video }));
    this.server.to(`channel:${body.channelId}`).emit('call:participants', { channelId: body.channelId, participants: await this.participants(body.channelId) });
  }

  private async leaveCall(socket: Socket, channelId: string) {
    await this.redis.client.hdel(this.callKey(channelId), socket.id);
    socket.data.calls = (socket.data.calls ?? []).filter((c: string) => c !== channelId);
    this.server.to(`channel:${channelId}`).emit('call:left', { channelId, socketId: socket.id });
    this.server.to(`channel:${channelId}`).emit('call:participants', { channelId, participants: await this.participants(channelId) });
  }
}
