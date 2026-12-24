'use client';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Clapperboard, Hand, Play } from 'lucide-react';
import { api } from '@/lib/api';
import type { Task } from '@/lib/types';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';
import { Button } from '../ui/button';
import { Menu, MenuItem } from '../ui/menu';
import { useDelivery } from '../delivery-context';
import { taskId } from './task-meta';
import { useUpdateTask } from './task-views';

const Tick = () => <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3.5 8.5 3 3 6-7" /></svg>;

/**
 * The one thing to do next with a task: take it, start it, deliver it, or close it.
 * Shown only to the person whose turn it is. Every step can be undone from the toast.
 */
export function NextStep({ task: t, prominent, className }: { task: Task; prominent?: boolean; className?: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const update = useUpdateTask();
  const { openDelivery } = useDelivery();
  const mine = t.assignee?.id === me.id;
  async function deliver() {
    // Lists don't carry the earlier delivery. Its title is what makes the new files the next version.
    const full = t.submissionId && !t.submission
      ? await qc.fetchQuery({ queryKey: ['tasks', 'one', t.id], queryFn: () => api<Task>(`/tasks/${t.id}`) }).catch(() => t) : t;
    openDelivery(t.project.id, { id: t.id, label: taskId(t), title: full.submission?.title ?? t.title, projectName: t.project.name, previousDeliveryId: full.submissionId });
  }
  const step: { label: string; icon: ReactNode; main?: boolean; run?: () => void; deliver?: () => void } | null =
    !t.assignee && (t.status === 'TODO' || t.status === 'BACKLOG')
      ? { label: tr('Take it'), icon: <Hand />, run: () => update.mutate({ id: t.id, assigneeId: me.id, status: 'IN_PROGRESS' }) }
    : mine && (t.status === 'TODO' || t.status === 'BACKLOG')
      ? { label: tr('Start'), icon: <Play />, run: () => update.mutate({ id: t.id, status: 'IN_PROGRESS' }) }
    : mine && t.status === 'IN_PROGRESS'
      ? { label: tr('Finish'), icon: <Tick />, main: true, run: undefined, deliver }
    : t.status === 'IN_REVIEW' && (me.role === 'ADMIN' || t.creator.id === me.id)
      ? { label: tr('Done'), icon: <Tick />, main: true, run: () => update.mutate({ id: t.id, status: 'DONE' }) }
    : null;
  if (!step) return null;
  const button = (
    <Button variant={prominent || step.main ? 'primary' : 'outline'} size={prominent ? 'md' : 'sm'} onClick={step.run} disabled={update.isPending}
      className={cn('justify-center [&>svg]:h-3.5 [&>svg]:w-3.5', className)}>
      {step.icon}{step.label}
    </Button>
  );
  // Work with files goes to review; anything else is simply done.
  return step.deliver ? (
    <Menu trigger={button}>
      <MenuItem icon={<Clapperboard />} onSelect={step.deliver}>{tr('Deliver files')}</MenuItem>
      <MenuItem icon={<Tick />} onSelect={() => update.mutate({ id: t.id, status: 'DONE' })}>{tr('No files, just done')}</MenuItem>
    </Menu>
  ) : button;
}
