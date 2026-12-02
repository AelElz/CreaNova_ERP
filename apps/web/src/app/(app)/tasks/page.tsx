'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Kanban, List, ListChecks, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { Project, Task } from '@/lib/types';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Empty, PageHeader, Skeleton, ErrorState } from '@/components/ui/misc';
import { useShell } from '@/components/shell-context';
import { TaskBoard, TaskList } from '@/components/tasks/task-views';
import { plural, tr } from '@/lib/i18n';

export default function MyWorkPage() {
  const me = useMe();
  const { createTask } = useShell();
  const [tab, setTab] = useState<'mine' | 'created' | 'all'>('mine');
  const [view, setView] = useState<'list' | 'board'>(() => { try { return (localStorage.getItem('cnh-task-view') as 'list' | 'board') || 'list'; } catch { return 'list'; } });
  const [project, setProject] = useState('');
  const [q, setQ] = useState('');
  const params = new URLSearchParams({ ...(tab === 'mine' ? { assignee: 'me' } : {}), ...(project ? { projectId: project } : {}), ...(q ? { q } : {}) }).toString();
  const tasks = useQuery({ queryKey: ['tasks', 'list', params], queryFn: () => api<Task[]>(`/tasks?${params}`) });
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects') });
  const data = (tasks.data ?? []).filter((t) => (tab === 'created' ? t.creator.id === me.id : true));
  const open = data.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELED').length;
  const setV = (v: 'list' | 'board') => { setView(v); try { localStorage.setItem('cnh-task-view', v); } catch {} };

  return (
    <>
      <PageHeader icon={<ListChecks />} title={tr('My work')} subtitle={plural(open, '{n} open task — press C anywhere to create one', '{n} open tasks — press C anywhere to create one')}
        actions={<Button onClick={() => createTask(project || undefined)}><Plus className="h-4 w-4" /> {tr('New task')} <kbd className="kbd ml-1 border-white/30 bg-white/10 text-white">C</kbd></Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-surface p-0.5">
          {([['mine', tr('Assigned to me')], ['created', tr('Created by me')], ['all', tr('All tasks')]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={cn('rounded-md px-3 py-1.5 text-[13px] font-medium max-md:py-2', tab === k ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink')}>{l}</button>
          ))}
        </div>
        <select value={project} onChange={(e) => setProject(e.target.value)} className="h-8 rounded-lg border border-line bg-card px-2 text-[13px] max-md:h-10" aria-label={tr('Filter by project')}>
          <option value="">{tr('All projects')}</option>
          {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Filter by title')} aria-label={tr('Filter tasks by title')} className="h-8 w-48 rounded-lg border border-line bg-card pl-8 pr-2 text-[13px] outline-none focus:border-teal-500 max-md:h-10" />
        </div>
        <span className="flex-1" />
        <div className="inline-flex rounded-lg bg-surface p-0.5">
          <button onClick={() => setV('list')} className={cn('rounded-md p-1.5 max-md:p-2.5', view === 'list' ? 'bg-card shadow-sm' : 'text-muted')} aria-label={tr('List view')} aria-pressed={view === 'list'}><List className="h-4 w-4" /></button>
          <button onClick={() => setV('board')} className={cn('rounded-md p-1.5 max-md:p-2.5', view === 'board' ? 'bg-card shadow-sm' : 'text-muted')} aria-label={tr('Board view')} aria-pressed={view === 'board'}><Kanban className="h-4 w-4" /></button>
        </div>
      </div>
      {tasks.isLoading ? <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        : tasks.isError && !tasks.data ? <ErrorState what="tasks" error={tasks.error} retry={() => tasks.refetch()} />
        : !data.length ? <Empty icon={<ListChecks />} title={tab === 'mine' ? tr('Nothing assigned to you') : tr('No tasks yet')} text={tr('Tasks track who shoots, edits or designs what — and by when.')} action={<Button onClick={() => createTask(project || undefined)}><Plus className="h-4 w-4" />{tr('Create a task')}</Button>} />
        : view === 'list' ? <TaskList tasks={data} showProject={!project} projectId={project || undefined} /> : <TaskBoard tasks={data} showProject={!project} projectId={project || undefined} />}
    </>
  );
}
