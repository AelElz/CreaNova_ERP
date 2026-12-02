'use client';
import { useRouter } from 'next/navigation';
import * as Popover from '@radix-ui/react-dropdown-menu';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign, Bell, CheckCheck, CheckCircle2, Clapperboard, FolderPlus, ListChecks, MessageCircle, MessagesSquare, RotateCcw, Smile } from 'lucide-react';
import { api } from '@/lib/api';
import type { Notification } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Avatar } from './ui/misc';
import { tr } from '@/lib/i18n';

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
  const count = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => api<{ count: number }>('/notifications/unread-count'), refetchInterval: 120_000 });
  const list = useQuery({ queryKey: ['notifications', 'list'], queryFn: () => api<Notification[]>('/notifications?take=30') });
  const readAll = useMutation({
    mutationFn: () => api('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const unread = count.data?.count ?? 0;

  async function open(n: Notification) {
    if (!n.readAt) {
      await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined);
      qc.invalidateQueries({ queryKey: ['notifications'] });
    }
    if (n.link) router.push(n.link);
  }

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          aria-label={`${tr('Notifications')}${unread ? ` (${tr('{n} unread', { n: unread })})` : ''}`}
          className={cn('relative rounded-full p-2 transition', variant === 'sidebar' ? 'text-white/90 hover:bg-white/10' : 'text-ink hover:bg-surface')}
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-white ring-2 ring-teal-600">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} className="z-50 w-[min(380px,calc(100vw-24px))] origin-[var(--radix-dropdown-menu-content-transform-origin)] overflow-hidden rounded-2xl border border-line/70 bg-card shadow-float animate-menu-in">
          <div className="flex items-center justify-between border-b border-line/60 px-4 py-3">
            <p className="headline text-base">{tr('Notifications')}</p>
            {unread > 0 && (
              <button onClick={(e) => { e.preventDefault(); readAll.mutate(); }} className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> {tr('Mark all read')}
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {!list.data?.length ? (
              <div className="px-6 py-12 text-center">
                <Bell className="mx-auto mb-2 h-7 w-7 text-faint" />
                <p className="text-sm font-medium">{tr('You’re all caught up')}</p>
                <p className="mt-0.5 text-xs text-muted">{tr('Reviews, comments and new deliveries show up here.')}</p>
              </div>
            ) : (
              list.data.map((n) => {
                const Icon = typeIcon[n.type];
                return (
                  <Popover.Item key={n.id} onSelect={() => open(n)} className={cn('flex cursor-pointer gap-3 px-4 py-3 outline-none transition data-[highlighted]:bg-surface', !n.readAt && 'bg-teal-50/60')}>
                    <div className="relative">
                      {n.actor ? <Avatar user={n.actor} size={36} /> : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-50 text-teal-600"><Icon className="h-4 w-4" /></span>}
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-card text-teal-600 shadow-sm"><Icon className="h-3 w-3" /></span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-snug"><span className={cn(!n.readAt && 'font-semibold')}>{n.title}</span></p>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{n.body}</p>}
                      <p className="mt-1 text-[11px] text-faint">{timeAgo(n.createdAt)}</p>
                    </div>
                    {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-500" />}
                  </Popover.Item>
                );
              })
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
