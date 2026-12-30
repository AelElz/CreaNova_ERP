import { AtSign, CheckCircle2, Clapperboard, FolderPlus, ListChecks, MessageCircle, MessagesSquare, Phone, RotateCcw, Share2, Smile, UserPlus } from 'lucide-react';

export const notificationIcon = {
  DELIVERY_NEW: Clapperboard,
  REVIEW_APPROVED: CheckCircle2,
  REVIEW_CHANGES: RotateCcw,
  COMMENT: MessageCircle,
  REACTION: Smile,
  MENTION_PROJECT: FolderPlus,
  PROJECT_NEW: FolderPlus,
  DIRECT_MESSAGE: MessagesSquare,
  MESSAGE_MENTION: AtSign,
  TASK_ASSIGNED: ListChecks,
  TASK_STATUS: ListChecks,
  TASK_COMMENT: MessageCircle,
  FILE_SHARED: Share2,
  CALL: Phone,
  ACCESS_REQUEST: UserPlus,
} as const;
