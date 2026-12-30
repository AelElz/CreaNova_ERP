import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { ServerOptions } from 'socket.io';

/** Socket.IO through Redis, so several API processes on the VPS share rooms and presence. */
export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;

  constructor(app: INestApplicationContext, private corsOrigin: (origin: string | undefined, cb: (e: Error | null, ok?: boolean) => void) => void) {
    super(app);
  }

  connectToRedis() {
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    this.adapterConstructor = createAdapter(new Redis(url), new Redis(url, { enableReadyCheck: false }));
  }

  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, { ...options, cors: { origin: this.corsOrigin, credentials: true }, maxHttpBufferSize: 1e6 });
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }
}
