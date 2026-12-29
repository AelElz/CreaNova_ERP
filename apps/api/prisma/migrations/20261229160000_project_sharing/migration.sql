ALTER TABLE "Share" ADD COLUMN "projectId" TEXT;
CREATE INDEX "Share_projectId_idx" ON "Share"("projectId");
ALTER TABLE "Share" ADD CONSTRAINT "Share_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
