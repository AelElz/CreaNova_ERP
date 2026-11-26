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
  /** Make every open tab of these users subscribe to a channel room. */
  joinRoom(userIds: string[], channelId: string) {
    for (const id of userIds) this.server?.in(`user:${id}`).socketsJoin(`channel:${channelId}`);
  }
  leaveRoom(userIds: string[], channelId: string) {
    for (const id of userIds) this.server?.in(`user:${id}`).socketsLeave(`channel:${channelId}`);
  }
}
