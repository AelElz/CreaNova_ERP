'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ListPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Project, Task, TaskPriority, TaskStatus, User } from '@/lib/types';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { Field, Input, Select, Textarea } from '../ui/input';
import { PRIORITIES, STATUSES, priorityMeta, statusMeta, taskId } from './task-meta';
import { tr } from '@/lib/i18n';

export function CreateTaskDialog({ open, onOpenChange, projectId, status }: { open: boolean; onOpenChange: (v: boolean) => void; projectId?: string; status?: TaskStatus }) {
  const qc = useQueryClient();
  const router = useRouter();
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects'), enabled: open });
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users'), enabled: open });
  const [f, setF] = useState({ projectId: '', title: '', description: '', status: 'TODO' as TaskStatus, priority: 'NONE' as TaskPriority, assigneeId: '', dueDate: '' });
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (open) setF((s) => ({ ...s, projectId: projectId ?? s.projectId ?? '', status: status ?? 'TODO', title: '', description: '' }));
  }, [open, projectId, status]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.projectId) return toast.error(tr('Pick a project'));
    setLoading(true);
    try {
      const t = await api<Task>('/tasks', { method: 'POST', json: { ...f, assigneeId: f.assigneeId || null, dueDate: f.dueDate || null, description: f.description || undefined } });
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
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('New task')} description={tr('Something someone needs to do — shoot, edit, design, deliver.')} icon={<ListPlus className="h-[18px] w-[18px]" />} className="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <Input autoFocus value={f.title} onChange={set('title')} placeholder={tr('Task title, e.g. Cut 15s teaser for Instagram')} required className="h-11 text-[15px] font-medium" aria-label={tr('Title')} />
        <Textarea value={f.description} onChange={set('description')} placeholder={tr('Add details, links, references… (optional)')} aria-label={tr('Description')} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr('Project')}>
            <Select value={f.projectId} onChange={set('projectId')} required>
              <option value="">{tr('Choose…')}</option>
              {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label={tr('Assignee')}>
            <Select value={f.assigneeId} onChange={set('assigneeId')}>
              <option value="">{tr('Unassigned')}</option>
              {users.data?.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
          <Field label={tr('Status')}>
            <Select value={f.status} onChange={set('status')}>{STATUSES.map((s) => <option key={s} value={s}>{statusMeta[s].label}</option>)}</Select>
          </Field>
          <Field label={tr('Priority')}>
            <Select value={f.priority} onChange={set('priority')}>{PRIORITIES.map((p) => <option key={p} value={p}>{priorityMeta[p].label}</option>)}</Select>
          </Field>
          <Field label={tr('Due date')}><Input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button>
          <Button type="submit" loading={loading}>{tr('Create task')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
