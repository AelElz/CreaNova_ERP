import { AtSign, CheckCircle2, Clapperboard, FolderPlus, ListChecks, MessageCircle, MessagesSquare, RotateCcw, Share2, Smile } from 'lucide-react';

export const notificationIcon = {
  DELIVERY_NEW: Clapperboard,
  REVIEW_APPROVED: CheckCircle2,
  REVIEW_CHANGES: RotateCcw,
  COMMENT: MessageCircle,
  REACTION: Smile,
  MENTION_PROJECT: FolderPlus,
  DIRECT_MESSAGE: MessagesSquare,
  MESSAGE_MENTION: AtSign,
  TASK_ASSIGNED: ListChecks,
  TASK_STATUS: ListChecks,
  TASK_COMMENT: MessageCircle,
  FILE_SHARED: Share2,
} as const;
