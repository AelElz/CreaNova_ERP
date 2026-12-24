'use client';
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListChecks, ListFilter, Plus, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { Project, Task } from '@/lib/types';
import { useMe } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Disclosure } from '@/components/ui/disclosure';
import { Input, Select } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Empty, PageHeader, Skeleton, ErrorState } from '@/components/ui/misc';
import { useShell } from '@/components/shell-context';
import { TaskBoard, TaskList } from '@/components/tasks/task-views';
import { plural, tr } from '@/lib/i18n';

type Tab = 'mine' | 'created' | 'all';
type View = 'list' | 'board';

export default function TasksPage() {
  const me = useMe();
  const { createTask } = useShell();
  const [tab, setTab] = useState<Tab>('mine');
  const [view, setView] = useState<View>(() => { try { return (localStorage.getItem('cnh-task-view') as View) || 'list'; } catch { return 'list'; } });
  const [filtering, setFiltering] = useState(false);
  const [project, setProject] = useState('');
  const [q, setQ] = useState('');
  const params = new URLSearchParams({ ...(tab === 'mine' ? { assignee: 'me' } : {}), ...(project ? { projectId: project } : {}), ...(q ? { q } : {}) }).toString();
  const tasks = useQuery({ queryKey: ['tasks', 'list', params], queryFn: () => api<Task[]>(`/tasks?${params}`), placeholderData: keepPreviousData });
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects'), enabled: filtering });
  const data = (tasks.data ?? []).filter((t) => (tab === 'created' ? t.creator.id === me.id : true));
  const open = data.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELED').length;
  const filters = Number(!!project) + Number(!!q);
  const pickView = (v: View) => { setView(v); try { localStorage.setItem('cnh-task-view', v); } catch {} };
  const clear = () => { setProject(''); setQ(''); };

  return (
    <>
      <PageHeader title={tr('Tasks')} subtitle={tasks.data ? plural(open, '{n} open task', '{n} open tasks') : ' '}
        actions={<Button onClick={() => createTask(project || undefined)}><Plus className="h-4 w-4" /> {tr('New task')}</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented<Tab> label={tr('Whose tasks')} value={tab} onChange={setTab} items={[{ value: 'mine', label: tr('Mine') }, { value: 'created', label: tr('I asked for') }, { value: 'all', label: tr('Everyone') }]} />
        <span className="flex-1" />
        <Button variant="ghost" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}><ListFilter className="h-4 w-4" />{filters ? plural(filters, '{n} filter', '{n} filters') : tr('Filter')}</Button>
        <Segmented<View> label={tr('Layout')} value={view} onChange={pickView} items={[{ value: 'list', label: tr('List') }, { value: 'board', label: tr('Board') }]} />
      </div>
      <Disclosure open={filtering}>
        <div className="flex flex-wrap items-center gap-2 px-0.5 py-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Words in the title')} aria-label={tr('Filter tasks by title')} className="max-w-60" />
          <Select value={project} onChange={(e) => setProject(e.target.value)} className="max-w-60" aria-label={tr('Filter by project')}>
            <option value="">{tr('All projects')}</option>
            {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          {filters > 0 && <Button variant="ghost" onClick={clear}><X className="h-4 w-4" />{tr('Clear')}</Button>}
        </div>
      </Disclosure>
      <div className="mt-3">
        {tasks.isLoading ? <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[60px]" />)}</div>
          : tasks.isError && !tasks.data ? <ErrorState what="tasks" error={tasks.error} retry={() => tasks.refetch()} />
          : !data.length && filters ? <Empty icon={<ListFilter />} title={tr('No task matches')} text={tr('Try other words or another project.')} action={<Button variant="outline" onClick={clear}>{tr('Clear filters')}</Button>} />
          : !data.length ? <Empty icon={<ListChecks />} title={tab === 'mine' ? tr('Nothing assigned to you') : tr('No tasks yet')} text={tr('Tasks track who shoots, edits or designs what — and by when.')} action={<Button onClick={() => createTask()}><Plus className="h-4 w-4" />{tr('Create a task')}</Button>} />
          : view === 'list' ? <TaskList tasks={data} showProject={!project} projectId={project || undefined} /> : <TaskBoard tasks={data} showProject={!project} projectId={project || undefined} />}
      </div>
    </>
  );
}
