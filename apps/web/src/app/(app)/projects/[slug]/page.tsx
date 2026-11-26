'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, ChevronLeft, Clapperboard, ExternalLink, FileText, FolderKanban, Images, ListChecks, MessagesSquare, Plus, Users } from 'lucide-react';
import type { Task } from '@/lib/types';
import { TaskBoard } from '@/components/tasks/task-views';
import { useShell } from '@/components/shell-context';
import { api } from '@/lib/api';
import type { Asset, Project, ProjectStatus } from '@/lib/types';
import { brandLabel, bytes, dateLabel, statusLabel, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AssetThumb, AssetViewer } from '@/components/asset-tile';
import { useMe } from '@/lib/session';
import { useDelivery } from '@/components/delivery-context';
import { FeedList } from '@/components/feed-list';
import { Button } from '@/components/ui/button';
import { Avatar, Card, Empty, GridSkeleton, PageHeader, PageSkeleton } from '@/components/ui/misc';

export default function ProjectPage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const { openDelivery } = useDelivery();
  const project = useQuery({ queryKey: ['projects', 'one', slug], queryFn: () => api<Project>(`/projects/${slug}`) });
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'timeline' | 'tasks' | 'files' | 'brief'>('timeline');
  const { createTask } = useShell();

  if (project.isLoading) return <PageSkeleton />;
  if (!project.data) return <p className="text-muted">Project not found.</p>;
  const p = project.data;
  const canEdit = me.role === 'ADMIN' || p.createdById === me.id;

  async function setStatus(status: ProjectStatus) {
    setSaving(true);
    try {
      await api(`/projects/${p.id}`, { method: 'PATCH', json: { status } });
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(`Marked as ${statusLabel[status].toLowerCase()}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:underline"><ChevronLeft className="h-4 w-4" /> Projects</Link>
      <PageHeader icon={<FolderKanban />} eyebrow={p.client ?? brandLabel(p.brand).toLowerCase()} title={p.name}
        subtitle={<>{brandLabel(p.brand)}{p.client ? ` · ${p.client}` : ''} · {p._count.submissions} deliveries</>}
        actions={<><Link href={`/chat`} onClick={async (e) => { e.preventDefault(); const r = await api<{ channels: { id: string; project: { id: string } | null }[] }>('/chat/channels'); const c = r.channels.find((x) => x.project?.id === p.id); window.location.href = c ? `/chat/${c.id}` : '/chat'; }}><Button variant="outline"><MessagesSquare className="h-4 w-4" /> Project chat</Button></Link><Button variant="accent" onClick={() => openDelivery(p.id)}><Plus className="h-4 w-4" /> Deliver to this project</Button></>} />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="mb-5 inline-flex rounded-full bg-surface p-1">
            {([['timeline', 'Timeline', Clapperboard], ['tasks', 'Tasks', ListChecks], ['files', `Files · ${p._count.assets}`, Images], ['brief', 'Brief', FileText]] as const).map(([k, l, I]) => (
              <button key={k} onClick={() => setTab(k)} className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition', tab === k ? 'bg-card text-teal-700 shadow-sm' : 'text-muted hover:text-ink')}>
                <I className="h-4 w-4" />{l}
              </button>
            ))}
          </div>
          {tab === 'timeline' && <FeedList params={{ projectId: p.id }} emptyAction={<Button variant="accent" onClick={() => openDelivery(p.id)}><Plus className="h-4 w-4" /> First delivery</Button>} />}
          {tab === 'tasks' && <ProjectTasks projectId={p.id} onCreate={() => createTask(p.id)} />}
          {tab === 'files' && <ProjectFiles projectId={p.id} />}
          {tab === 'brief' && (
            <Card className="p-6">
              {p.description ? <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{p.description}</p> : <p className="text-sm text-muted">No brief written for this project yet{canEdit ? ' — add one when you edit the project.' : '.'}</p>}
            </Card>
          )}
        </div>
        <aside className="space-y-5 xl:sticky xl:top-8 xl:self-start">
          {p.driveFolderUrl ? (
            <a href={p.driveFolderUrl} target="_blank" rel="noreferrer" className="brand-gradient flex items-center gap-3 rounded-3xl p-5 text-white shadow-card transition hover:shadow-float">
              <ExternalLink className="h-6 w-6" />
              <span><span className="headline block text-lg">Open in Google Drive</span><span className="text-[13px] text-white/80">Where this project’s files live</span></span>
            </a>
          ) : (
            <Card className="p-5 text-sm text-muted">No Drive folder linked yet. It’s created automatically once Google Drive storage is connected.</Card>
          )}
          <Card className="p-5">
            <h3 className="headline mb-3 text-base">Details</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Status</dt><dd className="font-medium">{statusLabel[p.status]}</dd></div>
              {p.dueDate && <div className="flex justify-between"><dt className="text-muted">Due</dt><dd className="flex items-center gap-1 font-medium"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(p.dueDate)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">Created by</dt><dd className="font-medium">{p.createdBy?.name}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Files</dt><dd className="font-medium">{p._count.assets}</dd></div>
            </dl>
            {p.description && <p className="mt-4 whitespace-pre-line border-t border-line/60 pt-4 text-sm text-ink-2">{p.description}</p>}
            {canEdit && (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line/60 pt-4">
                {(['ACTIVE', 'IN_REVIEW', 'DELIVERED', 'ARCHIVED'] as ProjectStatus[]).filter((s) => s !== p.status).map((s) => (
                  <Button key={s} size="sm" variant="secondary" disabled={saving} onClick={() => setStatus(s)}>{statusLabel[s]}</Button>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-5">
            <h3 className="headline mb-3 flex items-center gap-2 text-base"><Users className="h-4 w-4 text-teal-500" /> Team on this project</h3>
            <ul className="space-y-2">
              {p.members.map((m) => (
                <li key={m.id}>
                  <Link href={`/u/${m.username}`} className="flex items-center gap-2.5 rounded-xl p-1 hover:bg-surface">
                    <Avatar user={m} size={32} /><span className="text-sm font-medium">{m.name}</span>
                    <span className="ml-auto text-xs text-muted">{m.jobTitle}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}

function ProjectFiles({ projectId }: { projectId: string }) {
  const [viewing, setViewing] = useState<Asset | null>(null);
  const files = useQuery({ queryKey: ['projects', 'assets', projectId], queryFn: () => api<(Asset & { owner: { name: string } })[]>(`/projects/${projectId}/assets`) });
  if (files.isLoading) return <GridSkeleton count={6} aspect="aspect-square" className="grid-cols-2 sm:grid-cols-3" />;
  if (!files.data?.length) return <Empty icon={<Images />} title="No files yet" text="Every file delivered to this project shows up here." />;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {files.data.map((a) => (
          <div key={a.id}>
            <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-square" />
            <p className="mt-1.5 truncate text-[13px] font-medium">{a.name}</p>
            <p className="truncate text-xs text-muted">{a.owner.name} · {bytes(a.size)} · {timeAgo(a.createdAt)}</p>
          </div>
        ))}
      </div>
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

function ProjectTasks({ projectId, onCreate }: { projectId: string; onCreate: () => void }) {
  const q = useQuery({ queryKey: ['tasks', 'list', `projectId=${projectId}`], queryFn: () => api<Task[]>(`/tasks?projectId=${projectId}`) });
  if (q.isLoading) return <GridSkeleton count={4} aspect="h-24" />;
  if (!q.data?.length) return <Empty icon={<ListChecks />} title="No tasks yet" text="Split the job into tasks — shoot, edit, color, sound, deliver." action={<Button onClick={onCreate}><Plus className="h-4 w-4" />New task</Button>} />;
  return <TaskBoard tasks={q.data} projectId={projectId} />;
}
