import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class ActivityService {
  private log = new Logger('Activity');
  constructor(private prisma: PrismaService, private redis: RedisService) {}

  async record(userId: string, action: string, entityType?: string, entityId?: string, meta?: Prisma.InputJsonValue) {
    try {
      await this.prisma.activity.create({ data: { userId, action, entityType, entityId, meta } });
      await this.redis.invalidate('stats:');
    } catch (e) {
      this.log.warn(`Could not record activity ${action}: ${(e as Error).message}`);
    }
  }
}
