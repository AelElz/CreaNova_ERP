'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ExternalLink, FolderKanban, Plus, Search } from 'lucide-react';
import { api, assetUrl } from '@/lib/api';
import type { Project } from '@/lib/types';
import { brandLabel, dateLabel, statusLabel, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, Badge, Card, Empty, GridSkeleton, PageHeader, ErrorState } from '@/components/ui/misc';
import { NewProjectDialog } from '@/components/new-project-dialog';
import { plural, tr } from '@/lib/i18n';

const statusTone = { ACTIVE: 'teal', IN_REVIEW: 'orange', DELIVERED: 'green', ARCHIVED: 'gray' } as const;

export default function ProjectsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [brand, setBrand] = useState('');
  const [creating, setCreating] = useState(false);
  const params = new URLSearchParams({ ...(q && { q }), ...(status && { status }), ...(brand && { brand }) }).toString();
  const projects = useQuery({ queryKey: ['projects', params], queryFn: () => api<Project[]>(`/projects?${params}`) });

  return (
    <>
      <PageHeader icon={<FolderKanban />} eyebrow={tr('(02) client work')} title={tr('Projects')} subtitle={tr('Every client job, its deliveries and where it lives in Drive.')}
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> {tr('New project')}</Button>} />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search projects or clients')} className="pl-10" />
        </div>
        {[['', tr('All studios')], ['CREANOVA', 'CreaNova'], ['ROLL_STUDIO', 'Roll Studio']].map(([k, l]) => (
          <button key={k} onClick={() => setBrand(k)} className={cn('rounded-full px-4 py-2 text-sm font-medium', brand === k ? 'bg-teal-500 text-white' : 'bg-surface text-ink-2 hover:bg-line/70')}>{l}</button>
        ))}
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-full border border-line bg-card px-3 text-sm">
          <option value="">{tr('Open projects')}</option>
          {Object.entries(statusLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>

      {projects.isLoading ? <GridSkeleton /> : projects.isError && !projects.data ? <ErrorState what="projects" error={projects.error} retry={() => projects.refetch()} /> : !projects.data?.length ? (
        <Empty icon={<FolderKanban />} title={tr('No projects found')} text={tr('Create a project so the team can deliver into it.')} action={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> {tr('New project')}</Button>} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {projects.data.map((p) => (
            <Card key={p.id} className="group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-float">
              <Link href={`/projects/${p.slug}`} className="block">
                <div className="relative aspect-[16/9] overflow-hidden bg-teal-50">
                  {p.coverAssetId ? (
                    <img src={assetUrl.thumb(p.coverAssetId)} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="brand-gradient flex h-full w-full items-center justify-center"><img src="/logo-white.svg" alt="" className="h-12 w-12 opacity-80" /></div>
                  )}
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <Badge tone={statusTone[p.status]} className="bg-card/90 backdrop-blur">{statusLabel[p.status]}</Badge>
                  </div>
                </div>
                <div className="p-5">
                  <p className="flex items-baseline gap-2 text-xs font-medium uppercase tracking-wide text-teal-600">{brandLabel(p.brand)}{p.client && <span className="eyebrow text-[15px] normal-case tracking-normal text-ink-2">{p.client}</span>}</p>
                  <h3 className="headline mt-1 text-lg">{p.name}</h3>
                  <p className="mt-1 text-[13px] text-muted">
                    {plural(p._count.submissions, '{n} delivery', '{n} deliveries')} · {plural(p._count.assets, '{n} file', '{n} files')}
                    {p.lastDelivery && <> · {timeAgo(p.lastDelivery.createdAt)}</>}
                  </p>
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex -space-x-2">{p.members.slice(0, 5).map((m) => <Avatar key={m.id} user={m} size={28} />)}</div>
                    {p.dueDate && <span className="flex items-center gap-1 text-xs text-muted"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(p.dueDate)}</span>}
                  </div>
                </div>
              </Link>
              {p.driveFolderUrl && (
                <a href={p.driveFolderUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 border-t border-line/60 py-2.5 text-sm font-medium text-teal-600 hover:bg-teal-50">
                  <ExternalLink className="h-4 w-4" /> {tr('Open Drive folder')}
                </a>
              )}
            </Card>
          ))}
        </div>
      )}
      <NewProjectDialog open={creating} onOpenChange={setCreating} onCreated={() => qc.invalidateQueries({ queryKey: ['projects'] })} />
    </>
  );
}
