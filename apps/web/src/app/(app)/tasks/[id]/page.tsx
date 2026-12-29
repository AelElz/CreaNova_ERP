'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, Clapperboard, FolderKanban, Send, Trash2, UserCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Task } from '@/lib/types';
import { dateLabel, timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Card, Empty, Skeleton, ErrorState } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/confirm';
import { useDelivery } from '@/components/delivery-context';
import { AssigneeMenu, PriorityMenu, StatusMenu, useUpdateTask } from '@/components/tasks/task-views';
import { NextStep } from '@/components/tasks/next-step';
import { useRecordRecent } from '@/lib/recent';
import { PriorityIcon, StatusIcon, priorityMeta, statusMeta, taskId } from '@/components/tasks/task-meta';
import { tr } from '@/lib/i18n';

export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { openDelivery } = useDelivery();
  const update = useUpdateTask();
  const q = useQuery({ queryKey: ['tasks', 'one', id], queryFn: () => api<Task>(`/tasks/${id}`),
    placeholderData: () => qc.getQueriesData<Task[]>({ queryKey: ['tasks', 'list'] }).flatMap(([, v]) => v ?? []).find((t) => t.id === id) });
  useRecordRecent(me.id, q.data ? { kind: 'task', label: q.data.title, hint: q.data.project.name, href: `/tasks/${id}` } : null);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [comment, setComment] = useState('');
  // The page opens with what the list already knew. When the full task arrives, keep anything typed meanwhile.
  const synced = useRef({ id: '', title: '', desc: '' });
  useEffect(() => {
    if (!q.data) return;
    const was = synced.current;
    const now = { id: q.data.id, title: q.data.title, desc: q.data.description ?? '' };
    setTitle((cur) => (was.id !== now.id || cur === was.title ? now.title : cur));
    setDesc((cur) => (was.id !== now.id || cur === was.desc ? now.desc : cur));
    synced.current = now;
  }, [q.data?.id, q.isPlaceholderData]); // eslint-disable-line react-hooks/exhaustive-deps

  const addComment = useMutation({
    mutationFn: () => api(`/tasks/${id}/comments`, { method: 'POST', json: { body: comment } }),
    onSuccess: () => { setComment(''); qc.invalidateQueries({ queryKey: ['tasks', 'one', id] }); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const remove = useMutation({ mutationFn: () => api(`/tasks/${id}`, { method: 'DELETE' }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); router.push('/tasks'); toast.success(tr('Task deleted')); } });

  if (q.isLoading) return <div className="space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40" /></div>;
  const t = q.data;
  if (!t) return q.isError ? <ErrorState what="task" error={q.error} retry={() => q.refetch()} /> : <Empty icon={<FolderKanban />} title={tr('Task not found')} text={tr('It may have been deleted.')} action={<Link href="/tasks" className="text-sm font-medium text-teal-600 hover:underline">{tr('Back to tasks')}</Link>} />;
  const canDeliver = !['DONE', 'CANCELED'].includes(t.status) &&
    (me.role === 'ADMIN' || t.assignee?.id === me.id || t.creator.id === me.id);
  // The Finish button at the top already offers it to the person doing the task.
  const finishShown = t.status === 'IN_PROGRESS' && t.assignee?.id === me.id;
  const save = (data: Partial<Task>) => update.mutate({ id, ...(data as any) }, { onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', 'one', id] }) });

  return (
    <>
      <title>{`${taskId(t)} ${t.title} · CreaNova Hub`}</title>
      <div className="mb-4 flex min-h-9 items-center gap-2 text-sm text-muted">
        <Link href="/tasks" className="inline-flex items-center gap-1 hover:text-ink"><ChevronLeft className="h-4 w-4" />{tr('Tasks')}</Link>
        <span className="flex min-w-0 items-center gap-2 max-sm:hidden"><span>/</span><Link href={`/projects/${t.project.slug}`} className="truncate hover:text-ink">{t.project.name}</Link><span>/</span></span><span className="whitespace-nowrap tabular-nums">{taskId(t)}</span>
        <span className="flex-1" /><NextStep task={t} prominent />
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <textarea value={title} rows={1} maxLength={200} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} onBlur={() => title.trim() && title !== t.title && save({ title })}
            className="headline block w-full resize-none bg-transparent text-[24px] leading-tight outline-none [field-sizing:content]" aria-label={tr('Task title')} />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc !== (t.description ?? '') && save({ description: desc || null })}
            placeholder={tr('Add a description — references, links, shot list…')} rows={6} aria-label={tr('Description')}
            className="mt-3 min-h-24 w-full resize-y [field-sizing:content] supports-[field-sizing:content]:resize-none rounded-lg border border-transparent bg-transparent p-2 -ml-2 text-base leading-relaxed outline-none hover:border-line focus:border-teal-500/60" />

          <h2 className="mb-3 mt-8 text-sm font-semibold">{tr('Activity')}</h2>
          <ol className="space-y-4">
            <li className="flex items-center gap-2 text-sm text-muted"><Avatar user={t.creator} size={20} /><b className="font-medium text-ink-2">{t.creator.name}</b> {tr('created the task')} · {timeAgo(t.createdAt)}</li>
            {t.comments?.map((c) => (
              <li key={c.id} className="flex gap-3">
                <Avatar user={c.author} size={28} />
                <Card className="flex-1 px-4 py-3"><p className="text-xs"><b className="font-semibold">{c.author.name}</b> <span className="text-faint">· {timeAgo(c.createdAt)}</span></p><p className="mt-0.5 whitespace-pre-wrap text-base">{c.body}</p></Card>
              </li>
            ))}
          </ol>
          <form onSubmit={(e) => { e.preventDefault(); if (comment.trim()) addComment.mutate(); }} className="mt-4 flex items-end gap-2">
            <Avatar user={me} size={28} />
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder={tr('Leave a comment…')} aria-label={tr('Comment')}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && comment.trim()) addComment.mutate(); }}
              className="flex-1 resize-none rounded-lg border border-line bg-card px-3 py-2 text-base outline-none focus:border-teal-500" />
            <Button type="submit" size="icon" disabled={!comment.trim()} aria-label={tr('Send comment')}><Send className="h-4 w-4" /></Button>
          </form>
        </div>

        <aside className="space-y-1 lg:sticky lg:top-16 lg:self-start">
          <Prop label={tr('Status')}><StatusMenu task={t}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-hover"><StatusIcon status={t.status} />{statusMeta[t.status].label}</button></StatusMenu></Prop>
          <Prop label={tr('Priority')}><PriorityMenu task={t}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-hover"><PriorityIcon priority={t.priority} />{priorityMeta[t.priority].label}</button></PriorityMenu></Prop>
          <Prop label={tr('Assignee')}><AssigneeMenu task={t}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-hover">{t.assignee ? <><Avatar user={t.assignee} size={18} className="ring-0" />{t.assignee.name}</> : <><UserCircle2 className="h-[18px] w-[18px] text-faint" />{tr('Unassigned')}</>}</button></AssigneeMenu></Prop>
          <Prop label={tr('Due date')}>
            <label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-hover">
              <CalendarDays className="h-4 w-4 text-muted" />
              <input type="date" value={t.dueDate?.slice(0, 10) ?? ''} onChange={(e) => save({ dueDate: e.target.value || null } as any)} className="flex-1 bg-transparent outline-none" aria-label={tr('Due date')} />
            </label>
          </Prop>
          <Prop label={tr('Project')}><Link href={`/projects/${t.project.slug}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-hover"><FolderKanban className="h-4 w-4 text-muted" />{t.project.name}</Link></Prop>
          <Prop label={tr('Delivery')}>
            {t.submission && (
              <Link href={`/deliveries/${t.submission.id}`} className="block rounded-lg px-2 py-1.5 text-sm font-medium text-teal-700 hover:bg-hover">
                {t.submission.title} · v{t.submission.version}
                <span className="block text-xs font-normal text-muted">{{ PENDING: tr('Awaiting review'), APPROVED: tr('Approved'), CHANGES_REQUESTED: tr('Changes requested') }[t.submission.reviewStatus]}</span>
              </Link>
            )}
            {canDeliver && !finishShown && (
              <button onClick={() => openDelivery(t.project.id, {
                id, label: taskId(t), title: t.submission?.title ?? t.title, projectName: t.project.name, previousDeliveryId: t.submissionId,
              })} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-medium text-teal-700 hover:bg-hover">
                <Clapperboard size={16} />{t.submission ? tr('Post another delivery') : tr('Deliver this task')}
              </button>
            )}
            {!t.submission && (!canDeliver || finishShown) && <span className="px-2 text-sm text-muted">{tr('No linked delivery')}</span>}
          </Prop>
          <div className="!mt-4 border-t border-line pt-3 text-xs text-faint">{tr('Created {date} by {name}', { date: dateLabel(t.createdAt), name: t.creator.name })}{t.completedAt && ` · ${tr('done {when}', { when: timeAgo(t.completedAt) })}`}</div>
          {(me.role === 'ADMIN' || me.id === t.creator.id) && (
            <button onClick={async () => (await confirm({ title: tr('Delete {id}?', { id: taskId(t) }), message: tr('The task and its comments will be removed.'), confirmLabel: tr('Delete'), danger: true })) && remove.mutate()}
              className="!mt-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-red-500 hover:bg-red-500/10"><Trash2 className="h-4 w-4" />{tr('Delete task')}</button>
          )}
        </aside>
      </div>
    </>
  );
}

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_1fr] items-center">
      <span className="text-xs text-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
