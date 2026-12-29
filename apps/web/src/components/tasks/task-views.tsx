'use client';
import { useDeferredValue, useState, ViewTransition } from 'react';
import { smallScreen } from '@/lib/phone-bars';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, CircleCheck, CircleSlash, MessageCircle, MoreHorizontal, Plus, UserCircle2, UserRoundCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Task, TaskPriority, TaskStatus, User } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/misc';
import { Menu, MenuItem } from '../ui/menu';
import { useShell } from '../shell-context';
import { useMe } from '@/lib/session';
import { NextStep } from './next-step';
import { PRIORITIES, PriorityIcon, STATUSES, StatusIcon, priorityMeta, statusMeta, taskId } from './task-meta';
import { locale, tr } from '@/lib/i18n';

type TaskPatch = Partial<{ status: TaskStatus; priority: TaskPriority; assigneeId: string | null; dueDate: string | null; sortOrder: number; title: string; description: string | null }>;

/** Specific, human copy for what just changed ("CN-12 moved to In review"), or null for quiet edits like reordering. */
function describeChange(t: Task, data: TaskPatch, me: { id: string; name: string }, users?: User[]) {
  const id = taskId(t);
  if (data.status) return tr('{id} moved to {status}', { id, status: statusMeta[data.status].label });
  if (data.priority) return tr('{id} priority set to {p}', { id, p: priorityMeta[data.priority].label });
  if ('assigneeId' in data) {
    const who = data.assigneeId === me.id ? me.name : users?.find((u) => u.id === data.assigneeId)?.name;
    return data.assigneeId ? tr('{id} assigned to {who}', { id, who: who ?? tr('a teammate') }) : tr('{id} is now unassigned', { id });
  }
  if ('dueDate' in data) return data.dueDate ? tr('{id} due {date}', { id, date: new Date(data.dueDate).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }) : tr('{id} due date removed', { id });
  return null;
}

export function useUpdateTask() {
  const me = useMe();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & TaskPatch) =>
      api<Task>(`/tasks/${id}`, { method: 'PATCH', json: data }),
    onMutate: async ({ id, ...data }) => {
      // Remember the previous values so the change can be undone from the toast.
      const cached = qc.getQueriesData<Task[] | Task>({ queryKey: ['tasks'] })
        .flatMap(([, v]) => (Array.isArray(v) ? v : v && typeof v === 'object' && 'id' in v ? [v] : []))
        .find((t) => t.id === id);
      await qc.cancelQueries({ queryKey: ['tasks'] });
      const saved = [...qc.getQueriesData({ queryKey: ['tasks', 'list'] }), [['tasks', 'one', id], qc.getQueryData(['tasks', 'one', id])] as const];
      // Show the change at once, everywhere this task is on screen.
      const who = 'assigneeId' in data ? { assignee: qc.getQueryData<User[]>(['users'])?.find((u) => u.id === data.assigneeId) ?? (data.assigneeId && me.id === data.assigneeId ? me : null) } : {};
      const edit = (t: Task) => ({ ...t, ...data, ...who }) as Task;
      qc.setQueriesData<Task[]>({ queryKey: ['tasks', 'list'] }, (old) => old?.map((t) => (t.id === id ? edit(t) : t)));
      qc.setQueryData<Task>(['tasks', 'one', id], (old) => (old ? edit(old) : old));
      return { before: cached, rollback: () => saved.forEach(([key, value]) => value !== undefined && qc.setQueryData(key, value)) };
    },
    onSuccess: (_t, { id, ...data }, ctx) => {
      const before = ctx?.before;
      if (!before) return;
      const label = describeChange(before, data, me, qc.getQueryData<User[]>(['users']));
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
    onError: (e, _vars, ctx) => {
      ctx?.rollback();
      toast.error(`${ctx?.before ? `${tr('{id} wasn’t updated.', { id: taskId(ctx.before) })} ` : ''}${friendlyError(e)}`);
    },
  });
}

export function useUsers() {
  return useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users') });
}

const due = (d: string | null) => {
  if (!d) return null;
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  const date = new Date(y, m - 1, day);
  const now = new Date();
  // Whole calendar days, so a task due today isn't "late" from midnight on.
  const days = Math.round((date.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  const label = days === 0 ? tr('Today') : days === 1 ? tr('Tomorrow') : date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  return { label, late: days < 0, soon: days >= 0 && days <= 1 };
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

/** The few changes worth making without opening the task. Everything else is on its page. */
function TaskMenu({ t }: { t: Task }) {
  const me = useMe();
  const update = useUpdateTask();
  const closed = t.status === 'DONE' || t.status === 'CANCELED';
  return (
    <Menu trigger={<button className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface hover:text-ink max-md:h-11 max-md:w-9" aria-label={tr('More for {id}', { id: taskId(t) })}><MoreHorizontal className="h-4 w-4" /></button>}>
      {!closed && <MenuItem icon={<CircleCheck />} onSelect={() => update.mutate({ id: t.id, status: 'DONE' })}>{tr('Mark as done')}</MenuItem>}
      {closed && <MenuItem icon={<StatusIcon status="TODO" />} onSelect={() => update.mutate({ id: t.id, status: 'TODO' })}>{tr('Reopen')}</MenuItem>}
      {!closed && t.assignee?.id !== me.id && <MenuItem icon={<UserRoundCheck />} onSelect={() => update.mutate({ id: t.id, assigneeId: me.id })}>{tr('Assign to me')}</MenuItem>}
      {!closed && <MenuItem icon={<CircleSlash />} onSelect={() => update.mutate({ id: t.id, status: 'CANCELED' })}>{tr('Cancel task')}</MenuItem>}
    </Menu>
  );
}

function Due({ t, className }: { t: Task; className?: string }) {
  const d = due(t.dueDate);
  if (!d || t.status === 'DONE' || t.status === 'CANCELED') return null;
  return <span className={cn('inline-flex shrink-0 items-center gap-1', d.late ? 'font-medium text-red-600 dark:text-red-400' : d.soon ? 'text-orange-600 dark:text-orange-300' : '', className)}><CalendarDays className="h-3.5 w-3.5" />{d.late ? tr('Late · {date}', { date: d.label }) : d.label}</span>;
}

/** One task: open it by clicking anywhere, or do its next step. */
export function TaskRow({ t, showProject, hideStatus }: { t: Task; showProject?: boolean; hideStatus?: boolean }) {
  const me = useMe();
  const closed = t.status === 'DONE' || t.status === 'CANCELED';
  return (
    <div className="relative flex min-h-[60px] items-center gap-3 border-b border-line/60 px-3 py-2 transition-colors last:border-b-0 hover:bg-hover/60 md:px-4">
      {!hideStatus && <StatusIcon key={t.status} status={t.status} className="animate-confirm h-[18px] w-[18px]" />}
      <span className="min-w-0 flex-1">
        <Link href={`/tasks/${t.id}`} prefetch className={cn('line-clamp-2 text-base font-medium leading-snug after:absolute after:inset-0 sm:line-clamp-1', closed && 'text-muted line-through decoration-faint')}>{t.title}</Link>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted sm:flex-nowrap">
          {showProject && <span className="max-w-full truncate">{t.project.name}</span>}
          <Due t={t} />
          {t.priority === 'URGENT' && !closed && <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300"><PriorityIcon priority="URGENT" className="h-3.5 w-3.5" />{priorityMeta.URGENT.label}</span>}
          {t._count.comments > 0 && <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />{t._count.comments}</span>}
        </span>
      </span>
      {/* above the full-row link */}
      <span className="relative z-[1] flex shrink-0 items-center gap-1.5">
        {t.assignee && t.assignee.id !== me.id && <span title={t.assignee.name} className="mr-1 max-sm:hidden"><Avatar user={t.assignee} size={24} className="ring-0" /></span>}
        <NextStep task={t} className="min-w-[84px]" />
        {/* On a phone the title needs the room; the task's page has all of this. */}
        <span className="max-sm:hidden"><TaskMenu t={t} /></span>
      </span>
    </div>
  );
}

/** Lets rows glide to their new place when something changes. Very long lists just update. */
function Glide({ id, on, children }: { id: string; on: boolean; children: React.ReactNode }) {
  const [small] = useState(smallScreen);
  return on && !small ? <ViewTransition name={`task-${id}`} default="row">{children}</ViewTransition> : <>{children}</>;
}

/** Tasks grouped by where they stand. */
export function TaskList({ tasks, showProject, projectId }: { tasks: Task[]; showProject?: boolean; projectId?: string }) {
  const shown = useDeferredValue(tasks);
  const { createTask } = useShell();
  const [closed, setClosed] = useState<Record<string, boolean>>({ DONE: true, CANCELED: true });
  const order: TaskStatus[] = ['IN_PROGRESS', 'TODO', 'IN_REVIEW', 'BACKLOG', 'DONE', 'CANCELED'];
  // What is due first comes first; no date goes last.
  const byDue = (a: Task, b: Task) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9');
  const groups = order.map((s) => ({ s, items: shown.filter((t) => t.status === s).sort(byDue) })).filter((g) => g.items.length);
  const glide = shown.length <= 60;
  return (
    <div className="space-y-6">
      {groups.map(({ s, items }) => (
        <section key={s}>
          <div className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold">
            <button onClick={() => setClosed((c) => ({ ...c, [s]: !c[s] }))} className="flex min-h-8 flex-1 items-center gap-2 text-left" aria-expanded={!closed[s]}>
              <StatusIcon status={s} />{statusMeta[s].label}<span className="font-normal tabular-nums text-muted">{items.length}</span>
              <ChevronDown className={cn('h-4 w-4 text-faint transition-transform duration-200', closed[s] && '-rotate-90')} />
            </button>
            {s === 'TODO' && <button onClick={() => createTask(projectId, s)} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink" aria-label={tr('New task in {status}', { status: statusMeta[s].label })}><Plus className="h-4 w-4" /></button>}
          </div>
          {!closed[s] && <div className="overflow-hidden rounded-xl border border-line bg-card">{items.map((t) => <Glide key={t.id} id={t.id} on={glide}><TaskRow t={t} showProject={showProject} hideStatus /></Glide>)}</div>}
        </section>
      ))}
    </div>
  );
}

/** Board: drag cards between columns to change status. */
export function TaskBoard({ tasks, showProject, projectId }: { tasks: Task[]; showProject?: boolean; projectId?: string }) {
  const shown = useDeferredValue(tasks);
  const update = useUpdateTask();
  const { createTask } = useShell();
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const cols: TaskStatus[] = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
  const glide = shown.length <= 60;
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 md:mx-0 md:snap-none md:px-0">
      {cols.map((s) => {
        const items = shown.filter((t) => t.status === s);
        return (
          <section key={s} aria-label={statusMeta[s].label}
            onDragOver={(e) => { e.preventDefault(); setOver(s); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); setOver(null); setDragged(null); const id = e.dataTransfer.getData('text/task'); const t = tasks.find((x) => x.id === id); if (t && t.status !== s) update.mutate({ id, status: s, sortOrder: (items[0]?.sortOrder ?? 1000) - 1000 }); }}
            className={cn('flex w-[85vw] max-w-[320px] shrink-0 snap-start flex-col rounded-xl bg-surface/60 p-2 transition-[background-color,box-shadow] duration-150 md:w-[264px]', over === s && 'bg-teal-500/10 ring-1 ring-teal-500/40')}>
            <div className="mb-2 flex min-h-8 items-center gap-2 px-1.5 text-sm font-semibold">
              <StatusIcon status={s} />{statusMeta[s].label}<span className="font-normal tabular-nums text-muted">{items.length}</span><span className="flex-1" />
              <button onClick={() => createTask(projectId, s)} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink" aria-label={tr('New task in {status}', { status: statusMeta[s].label })}><Plus className="h-4 w-4" /></button>
            </div>
            <div className="flex min-h-16 flex-col gap-2">
              {items.map((t) => (
                <Glide key={t.id} id={t.id} on={glide}>
                  <article draggable onDragStart={(e) => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move'; setDragged(t.id); }} onDragEnd={() => { setDragged(null); setOver(null); }}
                    className={cn('relative cursor-grab rounded-lg border border-line bg-card p-3 shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-[border-color,opacity] hover:border-teal-500/40 active:cursor-grabbing', dragged === t.id && 'opacity-40')}>
                    <Link href={`/tasks/${t.id}`} draggable={false} className="block text-sm font-medium leading-snug after:absolute after:inset-0">{t.title}</Link>
                    <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                      {showProject && <span className="truncate">{t.project.name}</span>}
                      <Due t={t} />
                      <span className="flex-1" />
                      {t.assignee && <span title={t.assignee.name}><Avatar user={t.assignee} size={20} className="ring-0" /></span>}
                      <span className="relative z-[1] -my-1 -mr-1.5"><TaskMenu t={t} /></span>
                    </div>
                  </article>
                </Glide>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
