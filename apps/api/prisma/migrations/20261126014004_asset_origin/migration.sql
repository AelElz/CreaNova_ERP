-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "origin" TEXT NOT NULL DEFAULT 'library';

-- AlterTable
ALTER TABLE "UploadSession" ADD COLUMN     "origin" TEXT NOT NULL DEFAULT 'library';
