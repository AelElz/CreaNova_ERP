import { AlertOctagon, Circle, CircleCheck, CircleDashed, CircleDot, CircleSlash, Eye, SignalHigh, SignalLow, SignalMedium, Minus } from 'lucide-react';
import type { TaskPriority, TaskStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';

export const STATUSES: TaskStatus[] = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELED'];
export const PRIORITIES: TaskPriority[] = ['URGENT', 'HIGH', 'MEDIUM', 'LOW', 'NONE'];

export const statusMeta: Record<TaskStatus, { label: string; icon: typeof Circle; className: string }> = {
  BACKLOG: { get label() { return tr('Backlog'); }, icon: CircleDashed, className: 'text-faint' },
  TODO: { get label() { return tr('To do'); }, icon: Circle, className: 'text-muted' },
  IN_PROGRESS: { get label() { return tr('In progress'); }, icon: CircleDot, className: 'text-amber-500' },
  IN_REVIEW: { get label() { return tr('In review'); }, icon: Eye, className: 'text-teal-500' },
  DONE: { get label() { return tr('Done'); }, icon: CircleCheck, className: 'text-emerald-500' },
  CANCELED: { get label() { return tr('Canceled'); }, icon: CircleSlash, className: 'text-faint' },
};

export const priorityMeta: Record<TaskPriority, { label: string; icon: typeof Circle; className: string }> = {
  URGENT: { get label() { return tr('Urgent'); }, icon: AlertOctagon, className: 'text-amber-600 dark:text-amber-400' },
  HIGH: { get label() { return tr('High'); }, icon: SignalHigh, className: 'text-ink-2' },
  MEDIUM: { get label() { return tr('Medium'); }, icon: SignalMedium, className: 'text-ink-2' },
  LOW: { get label() { return tr('Low'); }, icon: SignalLow, className: 'text-muted' },
  NONE: { get label() { return tr('No priority'); }, icon: Minus, className: 'text-faint' },
};

export function StatusIcon({ status, className }: { status: TaskStatus; className?: string }) {
  const M = statusMeta[status];
  return <M.icon aria-label={M.label} className={cn('h-4 w-4 shrink-0', M.className, className)} />;
}
export function PriorityIcon({ priority, className }: { priority: TaskPriority; className?: string }) {
  const M = priorityMeta[priority];
  return <M.icon aria-label={M.label} className={cn('h-4 w-4 shrink-0', M.className, className)} />;
}
export const taskId = (t: { number: number; project: { key: string | null } }) => `${t.project.key ?? 'TSK'}-${t.number}`;
