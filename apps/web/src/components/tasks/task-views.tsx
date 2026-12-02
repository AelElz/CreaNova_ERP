'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, MessageCircle, Plus, UserCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Task, TaskPriority, TaskStatus, User } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/misc';
import { Menu, MenuItem } from '../ui/menu';
import { useShell } from '../shell-context';
import { PRIORITIES, PriorityIcon, STATUSES, StatusIcon, priorityMeta, statusMeta, taskId } from './task-meta';
import { locale, tr } from '@/lib/i18n';

type TaskPatch = Partial<{ status: TaskStatus; priority: TaskPriority; assigneeId: string | null; dueDate: string | null; sortOrder: number; title: string; description: string | null }>;

/** Specific, human copy for what just changed ("CN-12 moved to In review"), or null for quiet edits like reordering. */
function describeChange(t: Task, data: TaskPatch, users?: User[]) {
  const id = taskId(t);
  if (data.status) return tr('{id} moved to {status}', { id, status: statusMeta[data.status].label });
  if (data.priority) return tr('{id} priority set to {p}', { id, p: priorityMeta[data.priority].label });
  if ('assigneeId' in data) {
    const who = users?.find((u) => u.id === data.assigneeId)?.name;
    return data.assigneeId ? tr('{id} assigned to {who}', { id, who: who ?? tr('a teammate') }) : tr('{id} is now unassigned', { id });
  }
  if ('dueDate' in data) return data.dueDate ? tr('{id} due {date}', { id, date: new Date(data.dueDate).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }) : tr('{id} due date removed', { id });
  return null;
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & TaskPatch) =>
      api<Task>(`/tasks/${id}`, { method: 'PATCH', json: data }),
    onMutate: async ({ id, ...data }) => {
      // Remember the previous values so the change can be undone from the toast.
      const cached = qc.getQueriesData<Task[] | Task>({ queryKey: ['tasks'] })
        .flatMap(([, v]) => (Array.isArray(v) ? v : v && typeof v === 'object' && 'id' in v ? [v] : []))
        .find((t) => t.id === id);
      // optimistic update on every cached task list
      qc.setQueriesData<Task[]>({ queryKey: ['tasks', 'list'] }, (old) => old?.map((t) => (t.id === id ? { ...t, ...data } as Task : t)));
      return { before: cached };
    },
    onSuccess: (_t, { id, ...data }, ctx) => {
      const before = ctx?.before;
      if (!before) return;
      const label = describeChange(before, data, qc.getQueryData<User[]>(['users']));
      if (!label) return;
      // Restore exactly the fields that changed (a board drop also restores its old position).
      const restore = Object.fromEntries(Object.keys(data).map((k) => [k, (before as unknown as Record<string, unknown>)[k] ?? null])) as TaskPatch;
      const undo = () => api<Task>(`/tasks/${id}`, { method: 'PATCH', json: restore })
        .then(() => toast.success(tr('Undone — {id} is back as it was', { id: taskId(before) })))
        .catch((e) => toast.error(`${tr('Couldn’t undo.')} ${friendlyError(e)}`))
        .finally(() => qc.invalidateQueries({ queryKey: ['tasks'] }));
      toast.success(label, { action: { label: tr('Undo'), onClick: undo } });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
    onError: (e, _vars, ctx) => toast.error(`${ctx?.before ? `${tr('{id} wasn’t updated.', { id: taskId(ctx.before) })} ` : ''}${friendlyError(e)}`),
  });
}

export function useUsers() {
  return useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users') });
}

const due = (d: string | null) => {
  if (!d) return null;
  const date = new Date(d);
  const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
  return { label: date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }), late: days < 0, soon: days >= 0 && days <= 2 };
};

export function StatusMenu({ task, children }: { task: Task; children: React.ReactNode }) {
  const update = useUpdateTask();
  return (
    <Menu align="start" trigger={children as React.ReactElement}>
      {STATUSES.map((s) => <MenuItem key={s} icon={<StatusIcon status={s} />} onSelect={() => update.mutate({ id: task.id, status: s })}>{statusMeta[s].label}</MenuItem>)}
    </Menu>
  );
}
export function PriorityMenu({ task, children }: { task: Task; children: React.ReactNode }) {
  const update = useUpdateTask();
  return (
    <Menu align="start" trigger={children as React.ReactElement}>
      {PRIORITIES.map((p) => <MenuItem key={p} icon={<PriorityIcon priority={p} />} onSelect={() => update.mutate({ id: task.id, priority: p })}>{priorityMeta[p].label}</MenuItem>)}
    </Menu>
  );
}
export function AssigneeMenu({ task, children }: { task: Task; children: React.ReactNode }) {
  const update = useUpdateTask();
  const users = useUsers();
  return (
    <Menu align="end" trigger={children as React.ReactElement}>
      <MenuItem icon={<UserCircle2 />} onSelect={() => update.mutate({ id: task.id, assigneeId: null })}>{tr('Unassigned')}</MenuItem>
      {users.data?.map((u) => <MenuItem key={u.id} icon={<Avatar user={u} size={16} className="ring-0" />} onSelect={() => update.mutate({ id: task.id, assigneeId: u.id })}>{u.name}</MenuItem>)}
    </Menu>
  );
}

function TaskRow({ t, showProject }: { t: Task; showProject?: boolean }) {
  const d = due(t.dueDate);
  return (
    <div className="group flex h-10 items-center gap-2 border-b border-line/60 px-3 text-[13px] hover:bg-hover max-md:h-12">
      <PriorityMenu task={t}><button className="rounded p-1 hover:bg-surface" aria-label={`${tr('Priority')}: ${priorityMeta[t.priority].label}`}><PriorityIcon priority={t.priority} /></button></PriorityMenu>
      <span className="w-16 shrink-0 text-[12px] tabular-nums text-faint">{taskId(t)}</span>
      <StatusMenu task={t}><button className="rounded p-1 hover:bg-surface" aria-label={`${tr('Status')}: ${statusMeta[t.status].label}`}><StatusIcon status={t.status} /></button></StatusMenu>
      <Link href={`/tasks/${t.id}`} className={cn('min-w-0 flex-1 truncate font-medium', (t.status === 'DONE' || t.status === 'CANCELED') && 'text-muted line-through decoration-faint')}>{t.title}</Link>
      {t._count.comments > 0 && <span className="hidden items-center gap-0.5 text-[12px] text-faint sm:flex"><MessageCircle className="h-3.5 w-3.5" />{t._count.comments}</span>}
      {showProject && <Link href={`/projects/${t.project.slug}`} className="hidden max-w-[140px] truncate rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted hover:text-ink md:block">{t.project.name}</Link>}
      {d && <span className={cn('hidden items-center gap-1 text-[12px] sm:flex', d.late ? 'text-red-500' : d.soon ? 'text-orange-500' : 'text-muted')}><CalendarDays className="h-3.5 w-3.5" />{d.label}</span>}
      <AssigneeMenu task={t}>
        <button className="rounded-full" aria-label={t.assignee ? tr('Assigned to {name}', { name: t.assignee.name }) : tr('Assign')}>
          {t.assignee ? <Avatar user={t.assignee} size={22} className="ring-0" /> : <UserCircle2 className="h-[22px] w-[22px] text-faint" />}
        </button>
      </AssigneeMenu>
    </div>
  );
}

/** Linear-style list grouped by status. */
export function TaskList({ tasks, showProject, projectId }: { tasks: Task[]; showProject?: boolean; projectId?: string }) {
  const { createTask } = useShell();
  const [closed, setClosed] = useState<Record<string, boolean>>({ DONE: true, CANCELED: true });
  const groups = STATUSES.map((s) => ({ s, items: tasks.filter((t) => t.status === s) })).filter((g) => g.items.length);
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      {groups.map(({ s, items }) => (
        <section key={s}>
          <div className="group flex h-9 items-center gap-2 border-b border-line bg-surface/70 px-3 text-[12px] font-medium">
            <button onClick={() => setClosed((c) => ({ ...c, [s]: !c[s] }))} className="flex flex-1 items-center gap-2" aria-expanded={!closed[s]}>
              <ChevronDown className={cn('h-3.5 w-3.5 text-faint transition-transform', closed[s] && '-rotate-90')} />
              <StatusIcon status={s} />{statusMeta[s].label}<span className="text-faint">{items.length}</span>
            </button>
            <button onClick={() => createTask(projectId, s)} className="rounded p-1 text-faint opacity-0 hover:bg-hover hover:text-ink group-hover:opacity-100" aria-label={tr('New task in {status}', { status: statusMeta[s].label })}><Plus className="h-3.5 w-3.5" /></button>
          </div>
          {!closed[s] && items.map((t) => <TaskRow key={t.id} t={t} showProject={showProject} />)}
        </section>
      ))}
    </div>
  );
}

/** Kanban board — drag cards between columns to change status. */
export function TaskBoard({ tasks, showProject, projectId }: { tasks: Task[]; showProject?: boolean; projectId?: string }) {
  const update = useUpdateTask();
  const { createTask } = useShell();
  const [over, setOver] = useState<TaskStatus | null>(null);
  const cols: TaskStatus[] = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 md:mx-0 md:snap-none md:px-0">
      {cols.map((s) => {
        const items = tasks.filter((t) => t.status === s);
        return (
          <section key={s}
            onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/task'); const t = tasks.find((x) => x.id === id); if (t && t.status !== s) update.mutate({ id, status: s, sortOrder: (items[0]?.sortOrder ?? 1000) - 1000 }); }}
            className={cn('flex w-[85vw] max-w-[320px] shrink-0 snap-start flex-col rounded-xl bg-surface/60 p-2 transition md:w-[272px]', over === s && 'bg-teal-500/10 ring-1 ring-teal-500/40')}>
            <div className="mb-2 flex items-center gap-2 px-1 text-[12px] font-medium">
              <StatusIcon status={s} />{statusMeta[s].label}<span className="text-faint">{items.length}</span><span className="flex-1" />
              <button onClick={() => createTask(projectId, s)} className="rounded p-1 text-faint hover:bg-hover hover:text-ink" aria-label={tr('New task in {status}', { status: statusMeta[s].label })}><Plus className="h-3.5 w-3.5" /></button>
            </div>
            <div className="flex min-h-16 flex-col gap-2">
              {items.map((t) => {
                const d = due(t.dueDate);
                return (
                  <article key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/task', t.id)}
                    className="cursor-grab rounded-lg border border-line bg-card p-3 shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition hover:border-teal-500/40 active:cursor-grabbing">
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-faint">{taskId(t)}<span className="flex-1" />
                      <AssigneeMenu task={t}><button aria-label={tr('Assignee')}>{t.assignee ? <Avatar user={t.assignee} size={18} className="ring-0" /> : <UserCircle2 className="h-[18px] w-[18px]" />}</button></AssigneeMenu>
                    </div>
                    <Link href={`/tasks/${t.id}`} className="block text-[13px] font-medium leading-snug hover:text-teal-600">{t.title}</Link>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <PriorityMenu task={t}><button className="flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted"><PriorityIcon priority={t.priority} className="h-3 w-3" />{t.priority !== 'NONE' && priorityMeta[t.priority].label}</button></PriorityMenu>
                      {showProject && <span className="max-w-[120px] truncate rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted">{t.project.name}</span>}
                      {d && <span className={cn('flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[11px]', d.late ? 'text-red-500' : d.soon ? 'text-orange-500' : 'text-muted')}><CalendarDays className="h-3 w-3" />{d.label}</span>}
                      {t._count.comments > 0 && <span className="flex items-center gap-0.5 text-[11px] text-faint"><MessageCircle className="h-3 w-3" />{t._count.comments}</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
