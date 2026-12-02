'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, FolderKanban, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import type { Task } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PageHeader, Skeleton, ErrorState } from '@/components/ui/misc';
import { useShell } from '@/components/shell-context';
import { StatusIcon, taskId } from '@/components/tasks/task-meta';
import { locale, tr } from '@/lib/i18n';

type Cal = { tasks: Task[]; projects: { id: string; name: string; slug: string; dueDate: string; status: string }[] };
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function CalendarPage() {
  const { createTask } = useShell();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [mine, setMine] = useState(false);
  const days = useMemo(() => {
    const start = new Date(cursor);
    start.setDate(1 - ((start.getDay() + 6) % 7)); // weeks start Monday
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [cursor]);
  const q = useQuery({
    queryKey: ['tasks', 'calendar', key(days[0]), mine],
    queryFn: () => api<Cal>(`/calendar?from=${key(days[0])}&to=${key(days[41])}T23:59:59${mine ? '&mine=1' : ''}`),
  });
  const byDay = useMemo(() => {
    const map: Record<string, { tasks: Task[]; projects: Cal['projects'] }> = {};
    for (const t of q.data?.tasks ?? []) (map[t.dueDate!.slice(0, 10)] ??= { tasks: [], projects: [] }).tasks.push(t);
    for (const p of q.data?.projects ?? []) (map[p.dueDate.slice(0, 10)] ??= { tasks: [], projects: [] }).projects.push(p);
    return map;
  }, [q.data]);
  const today = key(new Date());
  const shift = (n: number) => setCursor((c) => { const d = new Date(c); d.setMonth(d.getMonth() + n); return d; });

  return (
    <>
      <PageHeader icon={<CalendarDays />} title={tr('Calendar')} subtitle={tr('Task due dates and project deadlines at a glance.')}
        actions={<Button onClick={() => createTask()}><Plus className="h-4 w-4" />{tr('New task')}</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="headline min-w-40 text-[17px]">{cursor.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</h2>
        <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label={tr('Previous month')}><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" size="sm" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d); }}>{tr('Today')}</Button>
        <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label={tr('Next month')}><ChevronRight className="h-4 w-4" /></Button>
        <span className="flex-1" />
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-teal-500" />{tr('Only my tasks')}</label>
      </div>
      {q.isLoading ? <Skeleton className="h-[600px] rounded-xl" /> : q.isError && !q.data ? <ErrorState what="the calendar" error={q.error} retry={() => q.refetch()} /> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <div className="grid min-w-[760px] grid-cols-7 border-b border-line bg-surface/70 text-[11px] font-semibold uppercase tracking-wider text-faint">
            {days.slice(0, 7).map((d) => d.toLocaleDateString(locale(), { weekday: 'short' })).map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
          </div>
          <div className="grid min-w-[760px] grid-cols-7">
            {days.map((d, i) => {
              const k = key(d);
              const cell = byDay[k];
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div key={i} className={cn('min-h-[112px] border-b border-r border-line/60 p-1.5', !inMonth && 'bg-surface/40', (i + 1) % 7 === 0 && 'border-r-0')}>
                  <div className="mb-1 flex justify-end"><span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[12px]', k === today ? 'bg-orange-500 font-semibold text-white' : inMonth ? 'text-ink-2' : 'text-faint')}>{d.getDate()}</span></div>
                  <div className="space-y-1">
                    {cell?.projects.map((p) => (
                      <Link key={p.id} href={`/projects/${p.slug}`} className="flex items-center gap-1 truncate rounded-md bg-teal-500 px-1.5 py-0.5 text-[11px] font-medium text-white" title={`${p.name} — ${tr('project deadline')}`}><FolderKanban className="h-3 w-3 shrink-0" /><span className="truncate">{p.name}</span></Link>
                    ))}
                    {cell?.tasks.slice(0, 4).map((t) => (
                      <Link key={t.id} href={`/tasks/${t.id}`} className="flex items-center gap-1 truncate rounded-md border border-line bg-card px-1.5 py-0.5 text-[11px] hover:border-teal-500/40" title={`${taskId(t)} ${t.title}`}>
                        <StatusIcon status={t.status} className="h-3 w-3" /><span className={cn('truncate', t.status === 'DONE' && 'text-muted line-through')}>{t.title}</span>
                      </Link>
                    ))}
                    {(cell?.tasks.length ?? 0) > 4 && <p className="px-1 text-[11px] text-muted">{tr('+{n} more', { n: cell!.tasks.length - 4 })}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
