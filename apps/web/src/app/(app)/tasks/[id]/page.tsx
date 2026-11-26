'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, Clapperboard, FolderKanban, Send, Trash2, UserCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Task } from '@/lib/types';
import { dateLabel, timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Card, Empty, Skeleton } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/confirm';
import { useDelivery } from '@/components/delivery-context';
import { AssigneeMenu, PriorityMenu, StatusMenu, useUpdateTask } from '@/components/tasks/task-views';
import { PriorityIcon, StatusIcon, priorityMeta, statusMeta, taskId } from '@/components/tasks/task-meta';

export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { openDelivery } = useDelivery();
  const update = useUpdateTask();
  const q = useQuery({ queryKey: ['tasks', 'one', id], queryFn: () => api<Task>(`/tasks/${id}`) });
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [comment, setComment] = useState('');
  useEffect(() => { if (q.data) { setTitle(q.data.title); setDesc(q.data.description ?? ''); } }, [q.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const addComment = useMutation({
    mutationFn: () => api(`/tasks/${id}/comments`, { method: 'POST', json: { body: comment } }),
    onSuccess: () => { setComment(''); qc.invalidateQueries({ queryKey: ['tasks', 'one', id] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const remove = useMutation({ mutationFn: () => api(`/tasks/${id}`, { method: 'DELETE' }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); router.push('/tasks'); toast.success('Task deleted'); } });

  if (q.isLoading) return <div className="space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40" /></div>;
  const t = q.data;
  if (!t) return <Empty icon={<FolderKanban />} title="Task not found" />;
  const save = (data: Partial<Task>) => update.mutate({ id, ...(data as any) }, { onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', 'one', id] }) });

  return (
    <>
      <title>{`${taskId(t)} ${t.title} · CreaNova Hub`}</title>
      <div className="mb-4 flex items-center gap-2 text-[13px] text-muted">
        <Link href="/tasks" className="inline-flex items-center gap-1 hover:text-ink"><ChevronLeft className="h-4 w-4" />My work</Link>
        <span>/</span><Link href={`/projects/${t.project.slug}`} className="hover:text-ink">{t.project.name}</Link><span>/</span><span className="tabular-nums">{taskId(t)}</span>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() && title !== t.title && save({ title })}
            className="headline w-full bg-transparent text-[24px] outline-none" aria-label="Task title" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc !== (t.description ?? '') && save({ description: desc || null })}
            placeholder="Add a description — references, links, shot list…" rows={6} aria-label="Description"
            className="mt-3 w-full resize-y rounded-lg border border-transparent bg-transparent p-2 -ml-2 text-[14px] leading-relaxed outline-none hover:border-line focus:border-teal-500/60" />

          <h2 className="mb-3 mt-8 text-[13px] font-semibold">Activity</h2>
          <ol className="space-y-4">
            <li className="flex items-center gap-2 text-[13px] text-muted"><Avatar user={t.creator} size={20} /><b className="font-medium text-ink-2">{t.creator.name}</b> created the task · {timeAgo(t.createdAt)}</li>
            {t.comments?.map((c) => (
              <li key={c.id} className="flex gap-3">
                <Avatar user={c.author} size={28} />
                <Card className="flex-1 px-4 py-3"><p className="text-[12px]"><b className="font-semibold">{c.author.name}</b> <span className="text-faint">· {timeAgo(c.createdAt)}</span></p><p className="mt-0.5 whitespace-pre-wrap text-[14px]">{c.body}</p></Card>
              </li>
            ))}
          </ol>
          <form onSubmit={(e) => { e.preventDefault(); if (comment.trim()) addComment.mutate(); }} className="mt-4 flex items-end gap-2">
            <Avatar user={me} size={28} />
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} placeholder="Leave a comment…" aria-label="Comment"
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && comment.trim()) addComment.mutate(); }}
              className="flex-1 resize-none rounded-lg border border-line bg-card px-3 py-2 text-[14px] outline-none focus:border-teal-500" />
            <Button type="submit" size="icon" disabled={!comment.trim()} aria-label="Send comment"><Send className="h-4 w-4" /></Button>
          </form>
        </div>

        <aside className="space-y-1 lg:sticky lg:top-6 lg:self-start">
          <Prop label="Status"><StatusMenu task={t}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-hover"><StatusIcon status={t.status} />{statusMeta[t.status].label}</button></StatusMenu></Prop>
          <Prop label="Priority"><PriorityMenu task={t}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-hover"><PriorityIcon priority={t.priority} />{priorityMeta[t.priority].label}</button></PriorityMenu></Prop>
          <Prop label="Assignee"><AssigneeMenu task={t}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-hover">{t.assignee ? <><Avatar user={t.assignee} size={18} className="ring-0" />{t.assignee.name}</> : <><UserCircle2 className="h-[18px] w-[18px] text-faint" />Unassigned</>}</button></AssigneeMenu></Prop>
          <Prop label="Due date">
            <label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-hover">
              <CalendarDays className="h-4 w-4 text-muted" />
              <input type="date" value={t.dueDate?.slice(0, 10) ?? ''} onChange={(e) => save({ dueDate: e.target.value || null } as any)} className="flex-1 bg-transparent outline-none" aria-label="Due date" />
            </label>
          </Prop>
          <Prop label="Project"><Link href={`/projects/${t.project.slug}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] hover:bg-hover"><FolderKanban className="h-4 w-4 text-muted" />{t.project.name}</Link></Prop>
          <Prop label="Delivery">
            {t.submission ? (
              <Link href={`/deliveries/${t.submission.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-teal-600 hover:bg-hover"><Clapperboard className="h-4 w-4" />{t.submission.title} v{t.submission.version}</Link>
            ) : (
              <button onClick={() => openDelivery(t.project.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-muted hover:bg-hover"><Clapperboard className="h-4 w-4" />Deliver this task…</button>
            )}
          </Prop>
          <div className="!mt-4 border-t border-line pt-3 text-[12px] text-faint">Created {dateLabel(t.createdAt)} by {t.creator.name}{t.completedAt && ` · done ${timeAgo(t.completedAt)}`}</div>
          {(me.role === 'ADMIN' || me.id === t.creator.id) && (
            <button onClick={async () => (await confirm({ title: `Delete ${taskId(t)}?`, message: 'The task and its comments will be removed.', confirmLabel: 'Delete', danger: true })) && remove.mutate()}
              className="!mt-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-red-500 hover:bg-red-500/10"><Trash2 className="h-4 w-4" />Delete task</button>
          )}
        </aside>
      </div>
    </>
  );
}

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_1fr] items-center">
      <span className="text-[12px] text-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
