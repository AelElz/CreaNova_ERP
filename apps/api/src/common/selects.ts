import { Prisma } from '@prisma/client';

/** Public user fields — never includes passwordHash. */
export const userPublicSelect = {
  id: true,
  email: true,
  studioRoles: { select: { key: true, label: true } },
  username: true,
  name: true,
  role: true,
  jobTitle: true,
  brand: true,
  bio: true,
  avatarKey: true,
  isActive: true,
  mustChangePassword: true,
  needsProfile: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export const userMiniSelect = {
  id: true,
  username: true,
  name: true,
  avatarKey: true,
  jobTitle: true,
  role: true,
} satisfies Prisma.UserSelect;

export const assetSelect = {
  id: true,
  name: true,
  mimeType: true,
  size: true,
  kind: true,
  status: true,
  driver: true,
  driveUrl: true,
  thumbnailKey: true,
  durationSec: true,
  width: true,
  height: true,
  folderId: true,
  projectId: true,
  submissionId: true,
  ownerId: true,
  createdAt: true,
} satisfies Prisma.AssetSelect;
