import { AlertOctagon, Circle, CircleCheck, CircleDashed, CircleDot, CircleSlash, Eye, SignalHigh, SignalLow, SignalMedium, Minus } from 'lucide-react';
import type { TaskPriority, TaskStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

export const STATUSES: TaskStatus[] = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELED'];
export const PRIORITIES: TaskPriority[] = ['URGENT', 'HIGH', 'MEDIUM', 'LOW', 'NONE'];

export const statusMeta: Record<TaskStatus, { label: string; icon: typeof Circle; className: string }> = {
  BACKLOG: { label: 'Backlog', icon: CircleDashed, className: 'text-faint' },
  TODO: { label: 'To do', icon: Circle, className: 'text-muted' },
  IN_PROGRESS: { label: 'In progress', icon: CircleDot, className: 'text-amber-500' },
  IN_REVIEW: { label: 'In review', icon: Eye, className: 'text-teal-500' },
  DONE: { label: 'Done', icon: CircleCheck, className: 'text-emerald-500' },
  CANCELED: { label: 'Canceled', icon: CircleSlash, className: 'text-faint' },
};

export const priorityMeta: Record<TaskPriority, { label: string; icon: typeof Circle; className: string }> = {
  URGENT: { label: 'Urgent', icon: AlertOctagon, className: 'text-orange-500' },
  HIGH: { label: 'High', icon: SignalHigh, className: 'text-ink-2' },
  MEDIUM: { label: 'Medium', icon: SignalMedium, className: 'text-ink-2' },
  LOW: { label: 'Low', icon: SignalLow, className: 'text-muted' },
  NONE: { label: 'No priority', icon: Minus, className: 'text-faint' },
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
