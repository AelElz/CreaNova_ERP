import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { userMiniSelect } from '../common/selects';

const tz = () => process.env.APP_TIMEZONE ?? 'Africa/Casablanca';

type MemberRow = {
  id: string; name: string; username: string; avatarKey: string | null; jobTitle: string | null; role: string;
  submissions_today: number; videos_today: number; files_today: number; bytes_today: number;
  submissions_week: number; submissions_total: number; last_delivery: Date | null; last_login: Date | null;
};

@Injectable()
export class StatsService {
  constructor(private prisma: PrismaService, private redis: RedisService) {}

  /** Admin dashboard: today's output per member + 14-day trend. Cached 30 s in Redis. */
  overview() {
    return this.redis.cached('stats:overview:v2', 30, async () => {
      const t = tz();
      const members = await this.prisma.$queryRaw<MemberRow[]>`
        WITH today AS (SELECT (now() AT TIME ZONE ${t})::date AS d)
        SELECT u.id, u.name, u.username, u."avatarKey", u."jobTitle", u.role::text AS role,
          (SELECT count(*) FROM "Submission" s WHERE s."authorId" = u.id
             AND (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = (SELECT d FROM today))::int AS submissions_today,
          (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = u.id AND a.kind = 'VIDEO'
             AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = (SELECT d FROM today))::int AS videos_today,
          (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = u.id
             AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = (SELECT d FROM today))::int AS files_today,
          (SELECT coalesce(sum(a.size),0) FROM "Asset" a WHERE a."ownerId" = u.id
             AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = (SELECT d FROM today))::float8 AS bytes_today,
          (SELECT count(*) FROM "Submission" s WHERE s."authorId" = u.id
             AND (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date > (SELECT d FROM today) - 7)::int AS submissions_week,
          (SELECT count(*) FROM "Submission" s WHERE s."authorId" = u.id)::int AS submissions_total,
          (SELECT max(s."createdAt") FROM "Submission" s WHERE s."authorId" = u.id) AS last_delivery,
          u."lastLoginAt" AS last_login
        FROM "User" u WHERE u."isActive" = true
        ORDER BY submissions_today DESC, videos_today DESC, u.name ASC`;

      const trend = await this.prisma.$queryRaw<{ day: Date; submissions: number; videos: number }[]>`
        WITH days AS (
          SELECT generate_series((now() AT TIME ZONE ${t})::date - 13, (now() AT TIME ZONE ${t})::date, interval '1 day')::date AS day
        )
        SELECT d.day,
          (SELECT count(*) FROM "Submission" s WHERE (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = d.day)::int AS submissions,
          (SELECT count(*) FROM "Asset" a WHERE a.kind = 'VIDEO' AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = d.day)::int AS videos
        FROM days d ORDER BY d.day`;

      const [projectsActive, pendingReview, totalFiles, storage, reviews, deadlines] = await Promise.all([
        this.prisma.project.count({ where: { status: { in: ['ACTIVE', 'IN_REVIEW'] } } }),
        this.prisma.submission.count({ where: { reviewStatus: 'PENDING' } }),
        this.prisma.asset.count(),
        this.prisma.asset.aggregate({ _sum: { size: true } }),
        this.prisma.submission.findMany({
          where: { reviewStatus: 'PENDING' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take: 5,
          select: {
            id: true, title: true, version: true, createdAt: true,
            project: { select: { name: true } }, author: { select: { name: true } },
          },
        }),
        this.prisma.task.findMany({
          where: {
            dueDate: { not: null }, status: { notIn: ['DONE', 'CANCELED'] },
            project: { status: { in: ['ACTIVE', 'IN_REVIEW'] } },
          },
          orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
          take: 5,
          select: {
            id: true, title: true, dueDate: true,
            project: { select: { name: true } }, assignee: { select: { name: true } },
          },
        }),
      ]);
      const today = trend[trend.length - 1];
      return {
        today: {
          submissions: today?.submissions ?? 0,
          videos: today?.videos ?? 0,
          activeMembers: members.filter((m) => m.files_today > 0 || m.submissions_today > 0).length,
          members: members.length,
        },
        reviews,
        deadlines,
        timeZone: t,
        projectsActive,
        pendingReview,
        totalFiles,
        storageBytes: Number(storage._sum.size ?? 0),
        trend,
        members,
      };
    });
  }

  /** Numbers shown on a member's profile. */
  member(userId: string) {
    return this.redis.cached(`stats:member:${userId}`, 30, async () => {
      const t = tz();
      const [row] = await this.prisma.$queryRaw<
        { today: number; week: number; total: number; videos_today: number; videos_total: number; files_total: number; bytes_total: number }[]
      >`
        SELECT
          (SELECT count(*) FROM "Submission" s WHERE s."authorId" = ${userId}
             AND (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = (now() AT TIME ZONE ${t})::date)::int AS today,
          (SELECT count(*) FROM "Submission" s WHERE s."authorId" = ${userId}
             AND (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date > (now() AT TIME ZONE ${t})::date - 7)::int AS week,
          (SELECT count(*) FROM "Submission" s WHERE s."authorId" = ${userId})::int AS total,
          (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = ${userId} AND a.kind = 'VIDEO'
             AND (a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = (now() AT TIME ZONE ${t})::date)::int AS videos_today,
          (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = ${userId} AND a.kind = 'VIDEO')::int AS videos_total,
          (SELECT count(*) FROM "Asset" a WHERE a."ownerId" = ${userId})::int AS files_total,
          (SELECT coalesce(sum(a.size),0) FROM "Asset" a WHERE a."ownerId" = ${userId})::float8 AS bytes_total`;
      const trend = await this.prisma.$queryRaw<{ day: Date; submissions: number }[]>`
        WITH days AS (
          SELECT generate_series((now() AT TIME ZONE ${t})::date - 13, (now() AT TIME ZONE ${t})::date, interval '1 day')::date AS day
        )
        SELECT d.day, (SELECT count(*) FROM "Submission" s WHERE s."authorId" = ${userId}
          AND (s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${t})::date = d.day)::int AS submissions
        FROM days d ORDER BY d.day`;
      return { ...row, trend };
    });
  }

  activity(take = 40, userId?: string) {
    return this.prisma.activity.findMany({
      where: userId ? { userId } : {},
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 200),
      include: { user: { select: userMiniSelect } },
    });
  }

  daily(from: string, to: string) {
    return this.prisma.dailyStat.findMany({
      where: { day: { gte: new Date(from), lte: new Date(to) } },
      orderBy: [{ day: 'desc' }],
    });
  }
}
