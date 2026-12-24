ALTER TABLE "User" ADD COLUMN "phone" TEXT, ADD COLUMN "termsAcceptedAt" TIMESTAMP(3);
ALTER TABLE "AccessRequest" ADD COLUMN "passwordHash" TEXT, ADD COLUMN "phone" TEXT, ADD COLUMN "roleKey" TEXT, ADD COLUMN "photoKey" TEXT, ADD COLUMN "termsAcceptedAt" TIMESTAMP(3);
