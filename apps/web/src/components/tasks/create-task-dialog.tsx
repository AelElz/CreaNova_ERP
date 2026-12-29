'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { lastProject, rememberProject } from '@/lib/recent';
import { useMe } from '@/lib/session';
import type { Project, Task, TaskPriority, TaskStatus, User } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { Disclosure } from '../ui/disclosure';
import { Field, Input, Select, Textarea } from '../ui/input';
import { PRIORITIES, STATUSES, priorityMeta, statusMeta, taskId } from './task-meta';
import { tr } from '@/lib/i18n';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
/** The coming Friday (today if it is Friday; next week's from the weekend). */
const friday = () => inDays((5 - new Date().getDay() + 7) % 7);

/** A title is enough: the rest is already filled in with the likely answer. */
export function CreateTaskDialog({ open, onOpenChange, projectId, status }: { open: boolean; onOpenChange: (v: boolean) => void; projectId?: string; status?: TaskStatus }) {
  const qc = useQueryClient();
  const router = useRouter();
  const me = useMe();
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects'), enabled: open });
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users'), enabled: open });
  const fresh = () => ({ projectId: projectId ?? lastProject(me.id), title: '', description: '', status: status ?? ('TODO' as TaskStatus), priority: 'NONE' as TaskPriority, assigneeId: me.id, dueDate: '' });
  const [f, setF] = useState(fresh);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (open) { setF(fresh()); setMore(false); } }, [open, projectId, status]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (patch: Partial<typeof f>) => setF((s) => ({ ...s, ...patch }));
  const known = projects.data?.some((p) => p.id === f.projectId);
  const project = known ? f.projectId : projects.data?.length === 1 ? projects.data[0].id : '';
  // On a Thursday "Tomorrow" already is Friday: never show the same day twice.
  const days: [string, string][] = [[inDays(0), tr('Today')], [inDays(1), tr('Tomorrow')], [friday(), tr('Friday')]];
  const chips = days.filter(([date], i) => days.findIndex(([d]) => d === date) === i);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return toast.error(tr('Pick a project'));
    setLoading(true);
    try {
      const t = await api<Task>('/tasks', { method: 'POST', json: { ...f, projectId: project, assigneeId: f.assigneeId || null, dueDate: f.dueDate || null, description: f.description || undefined } });
      rememberProject(me.id, project);
      toast.success(tr('{id} created', { id: taskId(t) }), { action: { label: tr('Open'), onClick: () => router.push(`/tasks/${t.id}`) } });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      onOpenChange(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('New task')} className="max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <Input autoFocus value={f.title} onChange={(e) => put({ title: e.target.value })} placeholder={tr('What needs to be done?')} required maxLength={200} className="h-12 text-lg font-medium" aria-label={tr('Title')} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr('Project')}>
            <Select value={project} onChange={(e) => put({ projectId: e.target.value })} required>
              <option value="">{tr('Choose…')}</option>
              {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label={tr('For')}>
            <Select value={f.assigneeId} onChange={(e) => put({ assigneeId: e.target.value })}>
              <option value={me.id}>{tr('Me')}</option>
              {users.data?.filter((u) => u.id !== me.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              <option value="">{tr('Anyone (not assigned)')}</option>
            </Select>
          </Field>
        </div>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink-2">{tr('Due')}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {chips.map(([date, label]) => (
              <button key={date} type="button" aria-pressed={f.dueDate === date} onClick={() => put({ dueDate: f.dueDate === date ? '' : date })}
                className={cn('min-h-9 rounded-lg border px-3 text-sm font-medium transition-[background-color,transform] duration-100 active:scale-[0.97] max-md:min-h-11', f.dueDate === date ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300' : 'border-line hover:bg-hover')}>{label}</button>
            ))}
            <Input type="date" value={f.dueDate} onChange={(e) => put({ dueDate: e.target.value })} aria-label={tr('Pick a date')} className="w-auto text-sm" />
          </div>
        </div>
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
          <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', !more && '-rotate-90')} />{tr('More details')}
        </button>
        <Disclosure open={more}>
          <div className="space-y-3 p-0.5 pb-1">
            <Textarea value={f.description} onChange={(e) => put({ description: e.target.value })} placeholder={tr('Add details, links, references… (optional)')} aria-label={tr('Description')} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={tr('Priority')}><Select value={f.priority} onChange={(e) => put({ priority: e.target.value as TaskPriority })}>{PRIORITIES.map((p) => <option key={p} value={p}>{priorityMeta[p].label}</option>)}</Select></Field>
              <Field label={tr('Status')}><Select value={f.status} onChange={(e) => put({ status: e.target.value as TaskStatus })}>{STATUSES.map((s) => <option key={s} value={s}>{statusMeta[s].label}</option>)}</Select></Field>
            </div>
          </div>
        </Disclosure>
        <Button type="submit" size="lg" loading={loading} className="w-full justify-center">{tr('Create task')}</Button>
      </form>
    </Dialog>
  );
}
