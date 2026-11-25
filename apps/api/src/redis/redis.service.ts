import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/** Small cache helper on top of Redis (dashboard numbers, Drive folder ids...). */
@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });

  async cached<T>(key: string, ttlSec: number, compute: () => Promise<T>): Promise<T> {
    const hit = await this.client.get(key).catch(() => null);
    if (hit) return JSON.parse(hit) as T;
    const value = await compute();
    await this.client.set(key, JSON.stringify(value), 'EX', ttlSec).catch(() => undefined);
    return value;
  }

  async invalidate(prefix: string) {
    const keys = await this.client.keys(`${prefix}*`).catch(() => [] as string[]);
    if (keys.length) await this.client.del(...keys);
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}
