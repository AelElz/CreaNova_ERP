import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './redis/redis.service';

@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService, private redis: RedisService) {}

  @Public()
  @Get()
  async health() {
    const db = await this.prisma.$queryRaw`SELECT 1`.then(() => 'ok').catch(() => 'down');
    const redis = await this.redis.client.ping().then(() => 'ok').catch(() => 'down');
    return { status: db === 'ok' && redis === 'ok' ? 'ok' : 'degraded', db, redis, storage: process.env.STORAGE_DRIVER ?? 'local' };
  }
}
