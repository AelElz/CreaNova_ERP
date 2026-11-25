'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Clapperboard, Film, FolderKanban, Newspaper, Plus, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import type { MemberStats, Project } from '@/lib/types';
import { useMe } from '@/lib/session';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDelivery } from '@/components/delivery-context';
import { FeedList } from '@/components/feed-list';
import { Button } from '@/components/ui/button';
import { Card, PageHeader, SectionTitle } from '@/components/ui/misc';

const filters = [
  { key: '', label: 'Everything' },
  { key: 'type=EDIT', label: 'Edited videos' },
  { key: 'type=FOOTAGE', label: 'Footage' },
  { key: 'type=DESIGN', label: 'Design' },
  { key: 'review=PENDING', label: 'Waiting review' },
];

export default function FeedPage() {
  const me = useMe();
  const { openDelivery } = useDelivery();
  const [filter, setFilter] = useState('');
  const [k, v] = filter.split('=');
  const stats = useQuery({ queryKey: ['stats', 'member', me.id], queryFn: () => api<MemberStats>(`/stats/member/${me.id}`) });
  const projects = useQuery({ queryKey: ['projects', 'recent'], queryFn: () => api<Project[]>('/projects') });
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <PageHeader
        icon={<Newspaper />}
        eyebrow="(01) studio feed"
        tabTitle="Feed"
        title={`${greet}, ${me.name.split(' ')[0]}`}
        subtitle="The latest work pushed by the studio — live."
        actions={<Button variant="accent" onClick={() => openDelivery()}><Plus className="h-4 w-4" /> New delivery</Button>}
      />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
            {filters.map((f) => (
              <button key={f.key} onClick={() => setFilter(f.key)}
                className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-medium transition', filter === f.key ? 'bg-teal-500 text-white shadow-sm' : 'bg-surface text-ink-2 hover:bg-line/70')}>
                {f.label}
              </button>
            ))}
          </div>
          <FeedList params={k ? { [k]: v } : {}} emptyAction={<Button variant="accent" onClick={() => openDelivery()}><Plus className="h-4 w-4" /> Post the first delivery</Button>} />
        </div>

        <aside className="space-y-5 xl:sticky xl:top-8 xl:self-start">
          <Card className="brand-gradient border-0 p-5 text-white">
            <p className="flex items-center gap-2 text-sm font-medium text-white/85"><Sparkles className="h-4 w-4" /> Your day</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div><div className="headline text-4xl tabular-nums">{stats.data?.today ?? '–'}</div><div className="text-[13px] text-white/80">deliveries today</div></div>
              <div><div className="headline text-4xl tabular-nums">{stats.data?.videos_today ?? '–'}</div><div className="text-[13px] text-white/80">videos uploaded</div></div>
            </div>
            <p className="mt-4 text-[13px] text-white/80">{stats.data?.week ?? 0} this week · {stats.data?.total ?? 0} all time</p>
          </Card>

          <Card className="p-5">
            <SectionTitle icon={<FolderKanban />} action={<Link href="/projects" className="text-sm font-medium text-teal-600 hover:underline">All</Link>}>Recent projects</SectionTitle>
            <ul className="space-y-1">
              {projects.data?.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.slug}`} className="group flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600"><Film className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      <span className="block text-xs text-muted">{p.lastDelivery ? `Last delivery ${timeAgo(p.lastDelivery.createdAt)}` : 'No delivery yet'}</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-faint transition group-hover:text-teal-600" />
                  </Link>
                </li>
              ))}
              {projects.data?.length === 0 && <li className="flex items-center gap-2 p-2 text-sm text-muted"><Clapperboard className="h-4 w-4" /> No projects yet</li>}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
