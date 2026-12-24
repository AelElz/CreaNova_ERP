'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { notificationIcon } from '@/lib/notification-icons';
import type { Notification } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { SignupApprovals } from '@/components/signup-approvals';
import { Avatar, Empty, PageHeader, Skeleton, ErrorState } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { useMe } from '@/lib/session';
import { tr } from '@/lib/i18n';

type Tab = 'all' | 'unread';
const KEY = ['notifications', 'list', 'inbox'];

/** One list. One click opens the thing itself and marks it read. */
export default function InboxPage() {
  const me = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');
  const list = useQuery({ queryKey: KEY, queryFn: () => api<Notification[]>('/notifications?take=100') });
  const markLocal = (id?: string) => qc.setQueryData<Notification[]>(KEY, (old) => old?.map((n) => (!id || n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const readOne = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), onMutate: (id) => { markLocal(id); }, onError: (e) => toast.error(friendlyError(e)), onSettled: refresh });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onMutate: () => { markLocal(); }, onError: (e) => toast.error(friendlyError(e)), onSettled: refresh });
  // The badge counts everything; this list holds the latest 100. The button must be able to clear both.
  const count = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => api<{ count: number }>('/notifications/unread-count') });
  const all = list.data ?? [];
  const unread = all.filter((n) => !n.readAt).length;
  const items = tab === 'unread' ? all.filter((n) => !n.readAt) : all;

  function open(n: Notification) {
    if (!n.readAt) readOne.mutate(n.id);
    if (n.link) router.push(n.link);
  }

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title={tr('Inbox')} actions={(unread > 0 || (count.data?.count ?? 0) > 0) && <Button variant="ghost" onClick={() => readAll.mutate()}><CheckCheck className="h-4 w-4" />{tr('Mark all read')}</Button>} />
      {me.role === 'ADMIN' && <SignupApprovals />}
      <Segmented<Tab> label={tr('Inbox')} value={tab} onChange={setTab} className="mb-4" items={[{ value: 'all', label: tr('All') }, { value: 'unread', label: tr('Unread'), count: unread }]} />
      {list.isLoading ? <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        : list.isError && !list.data ? <ErrorState what="your inbox" error={list.error} retry={() => list.refetch()} />
        : !items.length ? <Empty icon={<Inbox />} title={tr('Inbox zero')} text={tr('You’re all caught up. New reviews, mentions and assignments will land here.')} />
        : (
          <ul className="stagger overflow-hidden rounded-2xl border border-line bg-card">
            {items.map((n) => {
              const Icon = notificationIcon[n.type];
              return (
                <li key={n.id} className="border-b border-line/60 last:border-b-0">
                  <button onClick={() => open(n)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover/60 active:bg-hover">
                    <span className="relative shrink-0">
                      {n.actor ? <Avatar user={n.actor} size={36} className="ring-0" /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-teal-500/10 text-teal-600"><Icon className="h-4 w-4" /></span>}
                      {n.actor && <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-card text-teal-600"><Icon className="h-3 w-3" /></span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('line-clamp-2 text-base', n.readAt ? 'text-ink-2' : 'font-semibold')}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block truncate text-sm text-muted">{n.body}</span>}
                      <span className="mt-0.5 block text-xs text-muted sm:hidden">{timeAgo(n.createdAt)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted max-sm:hidden">{timeAgo(n.createdAt)}</span>
                    <span className={cn('h-2 w-2 shrink-0 rounded-full bg-teal-600 transition-transform duration-200', n.readAt && 'scale-0')} role={n.readAt ? undefined : 'img'} aria-label={n.readAt ? undefined : tr('Not read yet')} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
