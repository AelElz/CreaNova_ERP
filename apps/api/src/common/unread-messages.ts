import type { PrismaClient } from '@prisma/client';

/** Chat messages someone has not read yet (that arrived after `since`), without muted and archived conversations. */
export async function unreadMessages(db: Pick<PrismaClient, '$queryRaw'>, userId: string, since = new Date(0)) {
  const from = since.toISOString().replace('Z', ''); // the column has no time zone: UTC
  const [row] = await db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "Message" m
      JOIN "ChannelMember" cm ON cm."channelId" = m."channelId" AND cm."userId" = ${userId} AND cm.muted = false
      JOIN "Channel" c ON c.id = m."channelId" AND c.archived = false
      WHERE m."createdAt" > cm."lastReadAt" AND m."authorId" <> ${userId} AND m."createdAt" > ${from}::timestamp AND m."parentId" IS NULL AND m."deletedAt" IS NULL`;
  return row?.n ?? 0;
}
