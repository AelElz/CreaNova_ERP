'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCheck, Inbox } from 'lucide-react';
import { api } from '@/lib/api';
import type { Notification } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Avatar, Empty, PageHeader, Skeleton, ErrorState } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { typeIcon } from '@/components/notification-bell';
import { locale, tr } from '@/lib/i18n';

import { SignupApprovals } from '@/components/signup-approvals';
import { useMe } from '@/lib/session';

const filters = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'work', label: 'Deliveries & reviews', types: ['DELIVERY_NEW', 'REVIEW_APPROVED', 'REVIEW_CHANGES', 'COMMENT', 'REACTION'] },
  { key: 'chat', label: 'Messages', types: ['DIRECT_MESSAGE', 'MESSAGE_MENTION'] },
  { key: 'tasks', label: 'Tasks', types: ['TASK_ASSIGNED', 'TASK_STATUS', 'TASK_COMMENT', 'MENTION_PROJECT'] },
];

export default function InboxPage() {
  const me = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['notifications', 'list', 'inbox'], queryFn: () => api<Notification[]>('/notifications?take=100') });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  const f = filters.find((x) => x.key === filter)!;
  const items = (list.data ?? []).filter((n) => (filter === 'unread' ? !n.readAt : f.types ? f.types.includes(n.type) : true));
  const current = items.find((n) => n.id === selected) ?? null;

  async function open(n: Notification) {
    setSelected(n.id);
    if (!n.readAt) {
      await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined);
      qc.invalidateQueries({ queryKey: ['notifications'] });
    }
  }

  return (
    <>
      <PageHeader icon={<Inbox />} title={tr('Inbox')} subtitle={tr('Reviews, mentions, messages and task updates — everything that needs you.')}
        actions={<Button variant="outline" onClick={() => readAll.mutate()}><CheckCheck className="h-4 w-4" />{tr('Mark all read')}</Button>} />
      {me.role === 'ADMIN' && <SignupApprovals />}
      <div className="mb-4 flex flex-wrap gap-1">
        {filters.map((x) => (
          <button key={x.key} onClick={() => setFilter(x.key)} className={cn('rounded-lg px-3 py-1.5 text-[13px] font-medium max-md:py-2', filter === x.key ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300' : 'text-muted hover:bg-hover hover:text-ink')}>
            {tr(x.label)}{x.key === 'unread' && list.data ? ` · ${list.data.filter((n) => !n.readAt).length}` : ''}
          </button>
        ))}
      </div>
      {list.isLoading ? <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        : list.isError && !list.data ? <ErrorState what="your inbox" error={list.error} retry={() => list.refetch()} />
        : !items.length ? <Empty icon={<Inbox />} title={tr('Inbox zero')} text={tr('You’re all caught up. New reviews, mentions and assignments will land here.')} />
        : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <ul className="overflow-hidden rounded-xl border border-line">
              {items.map((n) => {
                const Icon = typeIcon[n.type];
                return (
                  <li key={n.id}>
                    <button onClick={() => open(n)} onDoubleClick={() => n.link && router.push(n.link)}
                      className={cn('flex w-full items-start gap-3 border-b border-line/60 px-3 py-3 text-left transition hover:bg-hover', selected === n.id && 'bg-teal-500/5', !n.readAt && 'bg-surface/50')}>
                      <span className="relative mt-0.5">
                        {n.actor ? <Avatar user={n.actor} size={30} /> : <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-teal-500/10 text-teal-600"><Icon className="h-4 w-4" /></span>}
                        <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-card text-teal-600 shadow-sm"><Icon className="h-2.5 w-2.5" /></span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('block truncate text-[13px]', !n.readAt ? 'font-semibold' : 'text-ink-2')}>{n.title}</span>
                        {n.body && <span className="block truncate text-[12px] text-muted">{n.body}</span>}
                      </span>
                      <span className="shrink-0 text-[11px] text-faint">{timeAgo(n.createdAt)}</span>
                      {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-500" aria-label={tr('Not read yet')} />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="hidden rounded-xl border border-line p-6 lg:block lg:sticky lg:top-6 lg:self-start">
              {current ? (
                <>
                  <div className="mb-4 flex items-center gap-3">{current.actor && <Avatar user={current.actor} size={40} />}<div><p className="text-[13px] font-semibold">{current.actor?.name ?? 'CreaNova Hub'}</p><p className="text-[12px] text-muted">{new Date(current.createdAt).toLocaleString(locale())}</p></div></div>
                  <h2 className="headline text-lg">{current.title}</h2>
                  {current.body && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-surface p-3 text-[14px] text-ink-2">{current.body}</p>}
                  {current.link && <Button className="mt-5" onClick={() => router.push(current.link!)}>{tr('Open')} <ArrowRight className="h-4 w-4" /></Button>}
                </>
              ) : <p className="py-16 text-center text-[13px] text-muted">{tr('Select a notification to preview it.')}<br />{tr('Double-click to open it directly.')}</p>}
            </div>
          </div>
        )}
    </>
  );
}
