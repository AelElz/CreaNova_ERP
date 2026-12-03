'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign, Bell, CheckCheck, CheckCircle2, Clapperboard, FolderPlus, ListChecks, MessageCircle, MessagesSquare, RotateCcw, Smile, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Notification } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { locale, useT } from '@/lib/i18n';

export const typeIcon = {
  DELIVERY_NEW: Clapperboard,
  REVIEW_APPROVED: CheckCircle2,
  REVIEW_CHANGES: RotateCcw,
  COMMENT: MessageCircle,
  REACTION: Smile,
  MENTION_PROJECT: FolderPlus,
  DIRECT_MESSAGE: MessagesSquare,
  MESSAGE_MENTION: AtSign,
  TASK_ASSIGNED: ListChecks,
  TASK_STATUS: ListChecks,
  TASK_COMMENT: MessageCircle,
} as const;

export function NotificationBell({ variant = 'sidebar' }: { variant?: 'sidebar' | 'bar' }) {
  const router = useRouter();
  const qc = useQueryClient();
  const t = useT();
  const [isOpen, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const count = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => api<{ count: number }>('/notifications/unread-count'), refetchInterval: 120_000 });
  const list = useQuery({ queryKey: ['notifications', 'list', 'bell'], queryFn: () => api<Notification[]>('/notifications?take=100'), enabled: isOpen });
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const read = useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: refresh,
    onError: (error) => toast.error(friendlyError(error)),
  });
  const readAll = useMutation({
    mutationFn: () => api('/notifications/read-all', { method: 'POST' }),
    onSuccess: refresh,
    onError: (error) => toast.error(friendlyError(error)),
  });
  const unread = count.data?.count ?? 0;
  const items = (list.data ?? []).filter((n) => filter === 'all' || !n.readAt);
  const groups = new Map<string, { label: string; items: Notification[] }>();
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  for (const item of items) {
    const date = new Date(item.createdAt);
    const key = date.toDateString();
    const label = key === today.toDateString() ? t('Today') : key === yesterday.toDateString() ? t('Yesterday') : date.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
    if (!groups.has(key)) groups.set(key, { label, items: [] });
    groups.get(key)!.items.push(item);
  }
  function navigate(href: string) {
    setOpen(false);
    router.push(href);
  }
  function openNotification(n: Notification) {
    if (!n.readAt) read.mutate(n.id);
    if (n.link?.startsWith('/') && !n.link.startsWith('//')) navigate(n.link);
  }
  const actionClass = 'min-h-11 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50';

  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label={`${t('Notifications')}${unread ? ` (${t('{n} unread', { n: unread })})` : ''}`}
          className={cn('relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-teal-600', variant === 'bar' && 'h-11 w-11')}>
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-frame" />}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/10" />
        <Dialog.Content className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+64px)] z-50 flex max-h-[calc(100dvh-env(safe-area-inset-top)-80px)] flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-float focus:outline-none sm:left-4 sm:right-auto sm:w-[480px] lg:top-14">
          <div className="flex shrink-0 items-center justify-between px-6 pb-5 pt-5">
            <Dialog.Title className="text-xl font-semibold tracking-tight">{t('Notifications')}</Dialog.Title>
            <Dialog.Description className="sr-only">{t('Reviews, comments and new deliveries show up here.')}</Dialog.Description>
            <Dialog.Close aria-label={t('Close')} className={cn(actionClass, 'flex w-11 items-center justify-center px-0')}><X className="h-6 w-6" /></Dialog.Close>
          </div>
          <div className="mx-6 mb-4 flex shrink-0 rounded-lg border border-line p-0.5" role="group" aria-label={t('Filter notifications')}>
            {(['all', 'unread'] as const).map((value) => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}
              className={cn(actionClass, 'flex-1', filter === value ? 'bg-surface text-ink ring-1 ring-inset ring-ink' : 'text-muted')}>
              {value === 'all' ? t('All') : `${t('Unread')} (${unread})`}
            </button>)}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6" aria-busy={list.isLoading}>
            {list.isLoading ? <p role="status" className="py-14 text-center text-sm text-muted">{t('Loading notifications…')}</p>
              : list.isError ? <div role="alert" className="py-12 text-center"><p className="text-sm text-muted">{t('Could not load notifications.')}</p><button type="button" className={actionClass} onClick={() => list.refetch()}>{t('Try again')}</button></div>
              : !items.length ? <div className="py-14 text-center"><Bell className="mx-auto mb-3 h-8 w-8 text-muted" /><p className="font-medium">{filter === 'unread' ? t('No unread notifications') : t('You’re all caught up')}</p><p className="mt-2 text-sm text-muted">{t('Reviews, comments and new deliveries show up here.')}</p></div>
              : Array.from(groups, ([key, group]) => <section key={key} className="pt-5 first:pt-2">
                <h3 className="mb-5 text-sm font-medium text-muted">{group.label}</h3>
                <ul className="space-y-7">
                  {group.items.map((n) => {
                    const Icon = typeIcon[n.type] ?? Bell;
                    return <li key={n.id} className="flex gap-4">
                      <div className="relative mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line text-muted">
                        <Icon className="h-5 w-5" />
                        {!n.readAt && <span aria-label={t('Unread')} className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-orange-500 ring-2 ring-card" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={cn('break-words text-sm leading-6', !n.readAt ? 'font-semibold' : 'font-medium')}>{n.title}</p>
                        {n.body && <p className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-muted">{n.body}</p>}
                        <time dateTime={n.createdAt} title={new Date(n.createdAt).toLocaleString(locale())} className="mt-2 block text-xs text-muted">{timeAgo(n.createdAt)}</time>
                        <div className="-ml-3 mt-2 flex flex-wrap items-center gap-1">
                          {n.link && <button type="button" className={cn(actionClass, 'ml-3 border border-ink')} onClick={() => openNotification(n)}>{t('Open')}</button>}
                          {!n.readAt && <button type="button" className={actionClass} disabled={read.isPending || readAll.isPending} onClick={() => read.mutate(n.id)}>{t('Mark as read')}</button>}
                        </div>
                      </div>
                    </li>;
                  })}
                </ul>
              </section>)}
            {(list.data?.length ?? 0) >= 100 && <p className="mt-6 text-xs text-muted">{t('Showing the latest 100 notifications.')}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-card px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6">
            <button type="button" className={actionClass} onClick={() => navigate('/settings')}>{t('Go to settings')}</button>
            <button type="button" className={cn(actionClass, 'inline-flex items-center gap-2 border border-ink')} disabled={!unread || readAll.isPending || read.isPending} onClick={() => readAll.mutate()}><CheckCheck className="h-4 w-4" />{t('Mark all read')}</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
