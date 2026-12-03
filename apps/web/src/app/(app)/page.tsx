'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Camera, Check, Clapperboard, Film, FolderKanban, ListChecks, MessagesSquare, Newspaper, Plus, Sparkles, X } from 'lucide-react';
import { useShell } from '@/components/shell-context';
import { api } from '@/lib/api';
import type { MemberStats, Project } from '@/lib/types';
import { useMe } from '@/lib/session';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDelivery } from '@/components/delivery-context';
import { FeedList } from '@/components/feed-list';
import { Button } from '@/components/ui/button';
import { Card, PageHeader, SectionTitle, ErrorState } from '@/components/ui/misc';
import { tr } from '@/lib/i18n';

const filters = [
  { key: '', label: 'Everything' },
  { key: 'type=EDIT', label: 'Edited videos' },
  { key: 'type=FOOTAGE', label: 'Footage' },
  { key: 'type=DESIGN', label: 'Design' },
  { key: 'review=PENDING', label: 'Waiting review' },
];

export default function FeedPage() {
  return <Suspense><Feed /></Suspense>;
}

function Feed() {
  const params = useSearchParams();
  const me = useMe();
  const { openDelivery } = useDelivery();
  const filter = filters.find(({ key }) => {
    const [field, value] = key.split('=');
    return field && params.get(field) === value;
  })?.key ?? '';
  const [k, v] = filter.split('=');
  const stats = useQuery({ queryKey: ['stats', 'member', me.id], queryFn: () => api<MemberStats>(`/stats/member/${me.id}`) });
  const projects = useQuery({ queryKey: ['projects', 'recent'], queryFn: () => api<Project[]>('/projects') });
  const hour = new Date().getHours();
  const greet = hour < 12 ? tr('Good morning') : hour < 18 ? tr('Good afternoon') : tr('Good evening');

  return (
    <>
      <PageHeader
        icon={<Newspaper />}
        tabTitle={tr('Feed')}
        title={`${greet}, ${me.name.split(' ')[0]}`}
        subtitle={tr('The latest work pushed by the studio — live.')}
        actions={<Button variant="accent" onClick={() => openDelivery()}><Plus className="h-4 w-4" /> {tr('New delivery')}</Button>}
      />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
            {filters.map((f) => (
              <Link key={f.key} href={f.key ? `/?${f.key}` : '/'} scroll={false} aria-current={filter === f.key ? 'page' : undefined}
                className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-medium transition', filter === f.key ? 'bg-teal-500 text-white shadow-sm' : 'bg-surface text-ink-2 hover:bg-line/70')}>
                {tr(f.label)}
              </Link>
            ))}
          </div>
          <FeedList params={k ? { [k]: v } : {}} emptyAction={<Button variant="accent" onClick={() => openDelivery()}><Plus className="h-4 w-4" /> {tr('Post the first delivery')}</Button>} />
        </div>

        <aside className="space-y-5 xl:sticky xl:top-8 xl:self-start">
          <GetStarted stats={stats.data} />
          <Card className="brand-gradient border-0 p-5 text-white">
            <p className="flex items-center gap-2 text-sm font-medium text-white/85"><Sparkles className="h-4 w-4" /> {tr('Your day')}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div><div className="headline text-4xl tabular-nums">{stats.data?.today ?? '–'}</div><div className="text-sm text-white/80">{tr('deliveries today')}</div></div>
              <div><div className="headline text-4xl tabular-nums">{stats.data?.videos_today ?? '–'}</div><div className="text-sm text-white/80">{tr('videos uploaded')}</div></div>
            </div>
            <p className="mt-4 text-sm text-white/80">{tr('{w} this week · {t} all time', { w: stats.data?.week ?? 0, t: stats.data?.total ?? 0 })}</p>
          </Card>

          <Card className="p-5">
            <SectionTitle icon={<FolderKanban />} action={<Link href="/projects" className="text-sm font-medium text-teal-600 hover:underline">{tr('All')}</Link>}>{tr('Recent projects')}</SectionTitle>
            <ul className="space-y-1">
              {projects.data?.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.slug}`} className="group flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600"><Film className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      <span className="block text-xs text-muted">{p.lastDelivery ? tr('Last delivery {when}', { when: timeAgo(p.lastDelivery.createdAt) }) : tr('No delivery yet')}</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-faint transition group-hover:text-teal-600" />
                  </Link>
                </li>
              ))}
              {projects.data?.length === 0 && <li className="flex items-center gap-2 p-2 text-sm text-muted"><Clapperboard className="h-4 w-4" /> {tr('No projects yet')}</li>}
              {projects.isError && !projects.data && <li><ErrorState inline what="projects" error={projects.error} retry={() => projects.refetch()} /></li>}
            </ul>
          </Card>
        </aside>
      </div>
      <div className="hidden lg:block lg:h-40" aria-hidden="true" />
    </>
  );
}

/** Onboarding checklist for new people — disappears once done or dismissed. */
function GetStarted({ stats }: { stats?: MemberStats }) {
  const me = useMe();
  const { createTask } = useShell();
  const { openDelivery } = useDelivery();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('cnh-onboarding-hidden') === '1'; } catch { return false; } });
  const [said, setSaid] = useState(() => { try { return localStorage.getItem('cnh-onboarding-chat') === '1'; } catch { return false; } });
  const tasks = useQuery({ queryKey: ['tasks', 'count-mine'], queryFn: () => api<unknown[]>('/tasks?assignee=me&open=1').then((r) => r.length) });
  const steps = [
    { done: !!me.avatarKey, label: 'Add a profile photo', icon: Camera, href: '/settings' },
    { done: (stats?.total ?? 0) > 0, label: 'Post your first delivery', icon: Clapperboard, run: () => openDelivery() },
    { done: said, label: 'Say hi in #general', icon: MessagesSquare, href: '/chat', mark: () => { setSaid(true); try { localStorage.setItem('cnh-onboarding-chat', '1'); } catch {} } },
    { done: (tasks.data ?? 0) > 0, label: 'Create or pick up a task', icon: ListChecks, run: () => createTask() },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (hidden || !left) return null;
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <p className="flex-1 text-sm font-semibold">{tr('Get started')} · {steps.length - left}/{steps.length}</p>
        <button onClick={() => { setHidden(true); try { localStorage.setItem('cnh-onboarding-hidden', '1'); } catch {} }} className="rounded p-1 text-faint hover:bg-hover" aria-label={tr('Hide checklist')}><X className="h-3.5 w-3.5" /></button>
      </div>
      <div className="mb-3 h-1 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${((steps.length - left) / steps.length) * 100}%` }} /></div>
      <ul className="space-y-1">
        {steps.map((s) => {
          const inner = (
            <>
              <span className={cn('flex h-5 w-5 items-center justify-center rounded-full border', s.done ? 'border-teal-500 bg-teal-500 text-white' : 'border-line text-faint')}>{s.done ? <Check className="h-3 w-3" /> : <s.icon className="h-3 w-3" />}</span>
              <span className={cn('text-sm', s.done && 'text-muted line-through')}>{tr(s.label)}</span>
            </>
          );
          return (
            <li key={s.label}>
              {s.href ? <Link href={s.href} onClick={s.mark} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-hover">{inner}</Link>
                : <button onClick={s.run} className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-hover">{inner}</button>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
