ALTER TYPE "NotificationType" ADD VALUE 'CALL';
ALTER TYPE "NotificationType" ADD VALUE 'ACCESS_REQUEST';
CREATE TABLE "PushSubscription" (
  "id" TEXT NOT NULL,
  "endpointHash" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PushSubscription_endpointHash_key" ON "PushSubscription"("endpointHash");
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");
-- Which edition of the terms someone accepted (0 = none, or before editions were counted).
ALTER TABLE "User" ADD COLUMN "termsVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AccessRequest" ADD COLUMN "termsVersion" INTEGER NOT NULL DEFAULT 0;
