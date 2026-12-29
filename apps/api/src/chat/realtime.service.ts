import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

/** Thin wrapper so services can push socket events without depending on the gateway. */
@Injectable()
export class RealtimeService {
  server?: Server;

  toChannel(channelId: string, event: string, data: unknown) {
    this.server?.to(`channel:${channelId}`).emit(event, data);
  }
  toUser(userId: string, event: string, data: unknown) {
    this.server?.to(`user:${userId}`).emit(event, data);
  }
  toAll(event: string, data: unknown) {
    this.server?.emit(event, data);
  }
  /**
   * Who is online, read from the open connections themselves (across every API process). Nothing is
   * stored, so a crash or restart can't leave people "online" for ever.
   */
  async onlineIds(): Promise<string[]> {
    return this.userIds(await this.sockets());
  }
  async isOnline(userId: string): Promise<boolean> {
    return this.userIds(await this.sockets(`user:${userId}`)).includes(userId);
  }
  private async sockets(room?: string) {
    if (!this.server) return [];
    const all = room ? this.server.in(room) : this.server;
    const here = room ? this.server.local.in(room) : this.server.local;
    // Another API process not answering must not break chat: fall back to the connections of this one.
    return all.fetchSockets().catch(() => here.fetchSockets());
  }
  private userIds(sockets: { data: { user?: { id: string } } }[]) {
    return [...new Set(sockets.flatMap((s) => (s.data.user ? [s.data.user.id] : [])))];
  }
  /** Make every open tab of these users subscribe to a channel room. */
  joinRoom(userIds: string[], channelId: string) {
    for (const id of userIds) this.server?.in(`user:${id}`).socketsJoin(`channel:${channelId}`);
  }
  leaveRoom(userIds: string[], channelId: string) {
    for (const id of userIds) this.server?.in(`user:${id}`).socketsLeave(`channel:${channelId}`);
  }
}
