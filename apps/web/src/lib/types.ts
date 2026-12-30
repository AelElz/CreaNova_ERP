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
  needsProfile?: boolean;
  needsTerms?: boolean;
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
  isPrivate: boolean;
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

export interface SubmissionDetail extends Submission {
  linkedTasks: { id: string; title: string; number: number; project: { key: string | null } }[];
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
  reviews: { id: string; title: string; version: number; createdAt: string; project: { name: string }; author: { name: string } }[];
  deadlines: { id: string; title: string; dueDate: string; project: { name: string }; assignee: { name: string } | null }[];
  timeZone: string;
  today: { submissions: number; videos: number; activeMembers: number; members: number };
  projectsActive: number;
  pendingReview: number;
  totalFiles: number;
  storageBytes: number;
  trend: { day: string; submissions: number; videos: number }[];
  members: MemberStatRow[];
}

/** Space on the drive that holds the uploaded files (admins only). */
export interface StorageSpace {
  total: number;
  free: number;
  hub: number;
  level: 'ok' | 'low' | 'full';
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
  type: 'DELIVERY_NEW' | 'REVIEW_APPROVED' | 'REVIEW_CHANGES' | 'COMMENT' | 'REACTION' | 'MENTION_PROJECT' | 'PROJECT_NEW' | 'DIRECT_MESSAGE' | 'MESSAGE_MENTION' | 'TASK_ASSIGNED' | 'TASK_STATUS' | 'TASK_COMMENT' | 'FILE_SHARED' | 'CALL' | 'ACCESS_REQUEST';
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

// ── Chat ─────────────────────────────────────────────────────────────
export type ChannelType = 'PUBLIC' | 'PRIVATE' | 'DIRECT' | 'PROJECT';
export interface ChannelSummary {
  id: string;
  name: string;
  topic: string | null;
  type: ChannelType;
  project: { id: string; slug: string; brand: Brand } | null;
  lastMessageAt: string;
  lastMessage: { body: string; author: string; createdAt: string } | null;
  members?: UserMini[];
  memberCount: number;
  muted: boolean;
  starred: boolean;
  unread: number;
  mentions: number;
}
export interface ChannelList {
  channels: ChannelSummary[];
  browse: { id: string; name: string; topic: string | null; _count: { members: number } }[];
  online: string[];
}
export interface ChannelDetail {
  id: string;
  name: string;
  topic: string | null;
  type: ChannelType;
  archived: boolean;
  createdById: string | null;
  members: UserMini[];
  project: { id: string; name: string; slug: string; brand: Brand; driveFolderUrl: string | null } | null;
  pinnedCount: number;
  isMember: boolean;
  muted: boolean;
  starred: boolean;
  online: string[];
}
export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  author: UserMini;
  body: string;
  kind: 'TEXT' | 'SYSTEM' | 'CALL' | 'DELIVERY';
  meta: Record<string, any> | null;
  parentId: string | null;
  replyCount: number;
  lastReplyAt: string | null;
  pinned: boolean;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  attachments: Asset[];
  reactions: { emoji: string; userId: string }[];
}

// ── Tasks ────────────────────────────────────────────────────────────
export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'CANCELED';
export type TaskPriority = 'NONE' | 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
export interface Task {
  id: string;
  number: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  sortOrder: number;
  submissionId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  project: { id: string; name: string; slug: string; key: string | null; brand: Brand };
  assignee: UserMini | null;
  creator: UserMini;
  _count: { comments: number };
  comments?: { id: string; body: string; createdAt: string; author: UserMini }[];
  submission?: { id: string; title: string; version: number; reviewStatus: ReviewStatus } | null;
}
