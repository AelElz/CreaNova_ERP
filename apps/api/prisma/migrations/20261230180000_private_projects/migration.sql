-- Existing projects were always shared with the team, so they stay that way.
ALTER TABLE "Project" ADD COLUMN "isPrivate" BOOLEAN NOT NULL DEFAULT false;
ALTER TYPE "NotificationType" ADD VALUE 'PROJECT_NEW';
