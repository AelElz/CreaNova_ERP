export type Role = 'ADMIN' | 'MEMBER';
export type Brand = 'CREANOVA' | 'ROLL_STUDIO';
export type ProjectStatus = 'ACTIVE' | 'IN_REVIEW' | 'DELIVERED' | 'ARCHIVED';
export type AssetKind = 'VIDEO' | 'IMAGE' | 'AUDIO' | 'DOCUMENT' | 'OTHER';
export type SubmissionType = 'EDIT' | 'FOOTAGE' | 'DESIGN' | 'DOCUMENT' | 'OTHER';
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED';

export interface UserMini {
  id: string;
  username: string;
  name: string;
  avatarKey: string | null;
  jobTitle: string | null;
  role: Role;
}

export interface User extends UserMini {
  email: string;
  brand: Brand;
  bio: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  _count?: { submissions: number; assets: number };
}

export interface Asset {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: AssetKind;
  status: 'PROCESSING' | 'READY' | 'FAILED';
  driver: 'LOCAL' | 'GDRIVE';
  driveUrl: string | null;
  thumbnailKey: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  folderId: string | null;
  projectId: string | null;
  submissionId: string | null;
  ownerId: string;
  createdAt: string;
  owner?: UserMini;
  project?: { id: string; name: string; slug: string } | null;
}

export interface ProjectLite {
  id: string;
  name: string;
  slug: string;
  brand: Brand;
  driveFolderUrl: string | null;
}

export interface Project extends ProjectLite {
  client: string | null;
  description: string | null;
  status: ProjectStatus;
  dueDate: string | null;
  coverAssetId: string | null;
  driveFolderId: string | null;
  createdAt: string;
  updatedAt: string;
  members: UserMini[];
  createdBy?: UserMini;
  createdById: string;
  _count: { submissions: number; assets: number };
  lastDelivery?: { createdAt: string; author: UserMini } | null;
}

export interface Submission {
  id: string;
  title: string;
  note: string | null;
  type: SubmissionType;
  version: number;
  externalUrl: string | null;
  reviewStatus: ReviewStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedBy: UserMini | null;
  author: UserMini;
  project: ProjectLite;
  assets: Asset[];
  reactions: Reaction[];
  createdAt: string;
  _count: { comments: number };
}

export interface Comment {
  id: string;
  body: string;
  createdAt: string;
  author: UserMini;
  assetId: string | null;
  timecodeSec: number | null;
  resolved: boolean;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  projectId: string | null;
  createdAt: string;
  _count: { assets: number; children: number };
  project?: { id: string; name: string; slug: string } | null;
}

export interface LibraryView {
  owner: UserMini;
  folder: Folder | null;
  breadcrumbs: { id: string; name: string }[];
  folders: Folder[];
  assets: Asset[];
  usage: { bytes: number; files: number };
}

export interface MemberStatRow {
  id: string;
  name: string;
  username: string;
  avatarKey: string | null;
  jobTitle: string | null;
  role: Role;
  submissions_today: number;
  videos_today: number;
  files_today: number;
  bytes_today: number;
  submissions_week: number;
  submissions_total: number;
  last_delivery: string | null;
  last_login: string | null;
}

export interface Overview {
  today: { submissions: number; videos: number; activeMembers: number; members: number };
  projectsActive: number;
  pendingReview: number;
  totalFiles: number;
  storageBytes: number;
  trend: { day: string; submissions: number; videos: number }[];
  members: MemberStatRow[];
}

export interface MemberStats {
  today: number;
  week: number;
  total: number;
  videos_today: number;
  videos_total: number;
  files_total: number;
  bytes_total: number;
  trend: { day: string; submissions: number }[];
}

export interface Activity {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  user: UserMini;
}

export interface Reaction {
  emoji: 'fire' | 'heart' | 'clap' | 'eyes';
  userId: string;
}

export interface Notification {
  id: string;
  type: 'DELIVERY_NEW' | 'REVIEW_APPROVED' | 'REVIEW_CHANGES' | 'COMMENT' | 'REACTION' | 'MENTION_PROJECT';
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  actor: UserMini | null;
}

export interface Version {
  id: string;
  version: number;
  createdAt: string;
  reviewStatus: ReviewStatus;
  assets: Asset[];
}

export interface SearchResults {
  projects: { id: string; name: string; slug: string; client: string | null; brand: Brand; status: ProjectStatus }[];
  deliveries: { id: string; title: string; version: number; createdAt: string; author: UserMini; project: { name: string; slug: string } }[];
  members: UserMini[];
  files: (Asset & { owner: { name: string; username: string } })[];
}
