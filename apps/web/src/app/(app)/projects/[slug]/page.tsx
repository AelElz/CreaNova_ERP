'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, ChevronLeft, ExternalLink, FolderKanban, Images, ListChecks, Lock, MessagesSquare, Plus, Send, Share2, Users } from 'lucide-react';
import type { Task } from '@/lib/types';
import { TaskBoard } from '@/components/tasks/task-views';
import { useShell } from '@/components/shell-context';
import { api, friendlyError } from '@/lib/api';
import type { Asset, Project, ProjectStatus } from '@/lib/types';
import { brandLabel, bytes, dateLabel, statusLabel, timeAgo } from '@/lib/format';
import { AssetThumb, AssetViewer } from '@/components/asset-tile';
import { canShareFile, ShareDialog, type ShareItem } from '@/components/share-dialog';
import { useRecordRecent } from '@/lib/recent';
import { useMe } from '@/lib/session';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/input';
import { useDelivery } from '@/components/delivery-context';
import { FeedList } from '@/components/feed-list';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Avatar, Card, Empty, GridSkeleton, PageHeader, PageSkeleton, ErrorState } from '@/components/ui/misc';
import { plural, tr } from '@/lib/i18n';

export default function ProjectPage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const router = useRouter();
  const { openDelivery } = useDelivery();
  const project = useQuery({ queryKey: ['projects', 'one', slug], queryFn: () => api<Project>(`/projects/${slug}`) });
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [share, setShare] = useState<ShareItem | null>(null);
  const [tab, setTab] = useState<'timeline' | 'tasks' | 'files' | 'brief'>('timeline');
  const { createTask } = useShell();

  useRecordRecent(me.id, project.data ? { kind: 'project', label: project.data.name, hint: project.data.client ?? undefined, href: `/projects/${slug}` } : null);

  if (project.isLoading) return <PageSkeleton />;
  if (!project.data) return project.isError ? <ErrorState what={'project'} error={project.error} retry={() => project.refetch()} /> : <Empty icon={<FolderKanban />} title={tr('Project not found')} text="It may have been renamed or deleted." action={<Link href="/projects" className="text-sm font-medium text-teal-600 hover:underline">{tr('All projects')}</Link>} />;
  const p = project.data;
  const canEdit = me.role === 'ADMIN' || p.createdById === me.id;

  async function openChat() {
    try {
      const { channels } = await api<{ channels: { id: string; project: { id: string } | null }[] }>('/chat/channels');
      const room = channels.find((c) => c.project?.id === p.id);
      router.push(room ? `/chat/${room.id}` : '/chat');
    } catch (e) { toast.error(friendlyError(e)); }
  }

  async function setStatus(status: ProjectStatus) {
    setSaving(true);
    try {
      await api(`/projects/${p.id}`, { method: 'PATCH', json: { status } });
      qc.invalidateQueries({ queryKey: ['projects'] });
      toast.success(tr('Marked as {status}', { status: statusLabel[status].toLowerCase() }));
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    setSaving(true);
    try {
      await api(`/projects/${p.id}`, { method: 'PATCH', json: { isPrivate: false } });
      await qc.invalidateQueries({ queryKey: ['projects'] });
      setPublishing(false);
      toast.success(tr('Project “{name}” published to the team', { name: p.name }));
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink"><ChevronLeft className="h-4 w-4" /> {tr('Projects')}</Link>
      <PageHeader eyebrow={p.client ?? brandLabel(p.brand).toLowerCase()} title={p.name}
        subtitle={<>{p.isPrivate && <span className="mr-2 inline-flex items-center gap-1 align-bottom font-medium text-ink-2"><Lock className="h-3.5 w-3.5" />{tr('Only you')}</span>}{brandLabel(p.brand)} · {plural(p._count.submissions, '{n} delivery', '{n} deliveries')}</>}
        actions={<>{canEdit && <Button variant="outline" onClick={() => setShare({ kind: 'project', id: p.id, name: p.name })}><Share2 className="h-4 w-4" /> {tr('Share')}</Button>}{p.isPrivate ? <Button variant="outline" onClick={() => setPublishing(true)}><Send className="h-4 w-4" /> {tr('Publish to the team')}</Button> : <Button variant="outline" onClick={openChat}><MessagesSquare className="h-4 w-4" /> {tr('Project chat')}</Button>}<Button onClick={() => openDelivery(p.id)}><Plus className="h-4 w-4" /> {tr('Deliver')}</Button></>} />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <Segmented label={tr('Project')} value={tab} onChange={setTab} className="mb-5" items={[
            { value: 'timeline', label: tr('Deliveries') }, { value: 'tasks', label: tr('Tasks') }, { value: 'files', label: tr('Files'), count: p._count.assets }, { value: 'brief', label: tr('Brief') },
          ]} />
          {tab === 'timeline' && <FeedList params={{ projectId: p.id }} emptyAction={<Button onClick={() => openDelivery(p.id)}><Plus className="h-4 w-4" /> {tr('First delivery')}</Button>} />}
          {tab === 'tasks' && <ProjectTasks projectId={p.id} onCreate={() => createTask(p.id)} />}
          {tab === 'files' && <ProjectFiles projectId={p.id} canShare={canEdit} />}
          {tab === 'brief' && (
            <Card className="p-6">
              {p.description ? <p className="whitespace-pre-line text-base leading-relaxed text-ink-2">{p.description}</p> : <p className="text-sm text-muted">{tr('No brief written for this project yet.')}</p>}
            </Card>
          )}
        </div>
        <aside className="space-y-5 xl:sticky xl:top-16 xl:self-start">
          {p.driveFolderUrl && (
            <a href={p.driveFolderUrl} target="_blank" rel="noreferrer" className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-sm font-medium transition-colors hover:bg-hover">
              <ExternalLink className="h-[18px] w-[18px] text-teal-600" />{tr('Open in Google Drive')}
            </a>
          )}
          <Card className="p-5">
            <h3 className="headline mb-3 text-base">{tr('Details')}</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3"><dt className="text-muted">{tr('Status')}</dt><dd className="font-medium">{canEdit ? <Select value={p.status} disabled={saving} onChange={(e) => setStatus(e.target.value as ProjectStatus)} aria-label={tr('Status')} className="w-auto text-sm">{(['ACTIVE', 'IN_REVIEW', 'DELIVERED', 'ARCHIVED'] as ProjectStatus[]).map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}</Select> : statusLabel[p.status]}</dd></div>
              {p.dueDate && <div className="flex justify-between"><dt className="text-muted">{tr('Due')}</dt><dd className="flex items-center gap-1 font-medium"><CalendarDays className="h-3.5 w-3.5" />{dateLabel(p.dueDate)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">{tr('Created by')}</dt><dd className="font-medium">{p.createdBy?.name}</dd></div>
                          </dl>
          </Card>
          <Card className="p-5">
            <h3 className="headline mb-3 flex items-center gap-2 text-base"><Users className="h-4 w-4 text-teal-500" /> {tr('Team on this project')}</h3>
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
      <Dialog open={publishing} onOpenChange={setPublishing} title={tr('Publish this project?')} icon={<Send className="h-[18px] w-[18px]" />}
        description={tr('Everyone on the team will see it, with its files and tasks, and get a notification. You can’t make it private again.')}>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPublishing(false)}>{tr('Cancel')}</Button>
          <Button loading={saving} onClick={publish}>{tr('Publish to the team')}</Button>
        </div>
      </Dialog>
      <ShareDialog item={share} onClose={() => setShare(null)} />
    </>
  );
}

function ProjectFiles({ projectId, canShare }: { projectId: string; canShare: boolean }) {
  const me = useMe();
  const [viewing, setViewing] = useState<Asset | null>(null);
  const files = useQuery({ queryKey: ['projects', 'assets', projectId], queryFn: () => api<(Asset & { owner: { name: string } })[]>(`/projects/${projectId}/assets`) });
  if (files.isLoading) return <GridSkeleton count={6} aspect="aspect-square" className="grid-cols-2 sm:grid-cols-3" />;
  if (files.isError && !files.data) return <ErrorState what={'files'} error={files.error} retry={() => files.refetch()} />;
  if (!files.data?.length) return <Empty icon={<Images />} title={tr('No files yet')} text={tr('Every file delivered to this project shows up here.')} />;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {files.data.map((a) => (
          <div key={a.id}>
            <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-square" />
            <p className="mt-1.5 truncate text-sm font-medium">{a.name}</p>
            <p className="truncate text-xs text-muted">{a.owner.name} · {bytes(a.size)} · {timeAgo(a.createdAt)}</p>
          </div>
        ))}
      </div>
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} canShare={canShare || canShareFile(me, viewing)} />
    </>
  );
}

function ProjectTasks({ projectId, onCreate }: { projectId: string; onCreate: () => void }) {
  const q = useQuery({ queryKey: ['tasks', 'list', `projectId=${projectId}`], queryFn: () => api<Task[]>(`/tasks?projectId=${projectId}`) });
  if (q.isLoading) return <GridSkeleton count={4} aspect="h-24" />;
  if (q.isError && !q.data) return <ErrorState what={'tasks'} error={q.error} retry={() => q.refetch()} />;
  if (!q.data?.length) return <Empty icon={<ListChecks />} title={tr('No tasks yet')} text={tr('Split the job into tasks — shoot, edit, color, sound, deliver.')} action={<Button onClick={onCreate}><Plus className="h-4 w-4" />{tr('New task')}</Button>} />;
  return <TaskBoard tasks={q.data} projectId={projectId} />;
}
