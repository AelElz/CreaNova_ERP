'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as D from '@radix-ui/react-dialog';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Bell, CheckCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { notificationIcon } from '@/lib/notification-icons';
import { useMe } from '@/lib/session';
import type { Notification } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SignupApprovals } from './signup-approvals';
import { NewDot } from './ui/new-dot';
import { Avatar, Empty, ErrorState, Skeleton, Spinner } from './ui/misc';

const PAGE = 30;
const LIST = ['notifications', 'list'];
type Pages = InfiniteData<Notification[], string>;

type Unread = { count: number; projects: number; tasks: number };
const nothing: Unread = { count: 0, projects: 0, tasks: 0 };
export function useUnread() {
  return useQuery({ queryKey: ['notifications', 'count'], queryFn: () => api<Unread>('/notifications/unread-count'), refetchInterval: 120_000 }).data ?? nothing;
}
export const useUnreadCount = () => useUnread().count;

/** Being on the page a notification points at is reading it: its dot goes away everywhere. */
export function useSeenPage(pathname: string, unread: number) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!unread || pathname === '/' || pathname === '/inbox') return;
    const seen = () => {
      if (document.visibilityState !== 'visible') return;
      api<{ count: number }>('/notifications/page-opened', { method: 'POST', json: { path: pathname } })
        .then(({ count }) => { if (count) void qc.invalidateQueries({ queryKey: ['notifications'] }); })
        .catch(() => undefined); // it stays unread, nothing is lost
    };
    seen();
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [pathname, unread, qc]);
}

/** Marks one (or, without an id, all) as read: on screen at once, then on the server. */
export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) => api(id ? `/notifications/${id}/read` : '/notifications/read-all', { method: 'POST' }),
    onMutate: (id) => {
      const now = new Date().toISOString();
      qc.setQueriesData<Pages>({ queryKey: LIST }, (old) => old && { ...old, pages: old.pages.map((p) => p.map((n) => (!id || n.id === id ? { ...n, readAt: n.readAt ?? now } : n))) });
    },
    onError: (e) => { toast.error(friendlyError(e)); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

const period = (iso: string) => {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const at = new Date(iso).getTime();
  return at >= midnight ? 'Today' : at >= midnight - 6 * 86_400_000 ? 'This week' : 'Earlier';
};

/** Every notification, newest first: older ones load while you scroll. */
export function NotificationList({ unread = false, onOpen }: { unread?: boolean; onOpen?: () => void }) {
  const router = useRouter();
  const read = useMarkRead();
  const q = useInfiniteQuery({
    queryKey: [...LIST, unread ? 'unread' : 'all'],
    queryFn: ({ pageParam }) => api<Notification[]>(`/notifications?take=${PAGE}${unread ? '&unread=1' : ''}${pageParam ? `&cursor=${pageParam}` : ''}`),
    initialPageParam: '',
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1].id : undefined),
  });
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [q]);

  if (q.isLoading) return <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (q.isError && !q.data) return <ErrorState inline what="your inbox" error={q.error} retry={() => q.refetch()} />;
  const items = q.data?.pages.flat() ?? [];
  if (!items.length) return <Empty icon={<Bell />} title={tr('You’re all caught up')} text={tr('You’re all caught up. New reviews, mentions and assignments will land here.')} />;

  const groups: { title: string; items: Notification[] }[] = [];
  for (const n of items) {
    const title = period(n.createdAt);
    if (groups.at(-1)?.title === title) groups.at(-1)!.items.push(n);
    else groups.push({ title, items: [n] });
  }
  const open = (n: Notification) => {
    if (!n.readAt) read.mutate(n.id);
    onOpen?.();
    if (n.link) router.push(n.link);
  };
  return (
    <>
      {groups.map((g) => (
        <section key={g.title} className="mb-5">
          <h3 className="headline mb-1.5 px-1 text-base">{tr(g.title)}</h3>
          <ul className="stagger overflow-hidden rounded-2xl border border-line bg-card">
            {g.items.map((n) => <Row key={n.id} n={n} onClick={() => open(n)} />)}
          </ul>
        </section>
      ))}
      <div ref={end} className="flex min-h-px justify-center">{q.isFetchingNextPage && <Spinner />}</div>
    </>
  );
}

function Row({ n, onClick }: { n: Notification; onClick: () => void }) {
  const Icon = notificationIcon[n.type];
  return (
    <li className="border-b border-line/60 last:border-b-0">
      <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover/60 active:bg-hover">
        <span className="relative shrink-0">
          {n.actor ? <Avatar user={n.actor} size={40} className="ring-0" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-teal-500/10 text-teal-600"><Icon className="h-4 w-4" /></span>}
          {n.actor && <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-card text-teal-600"><Icon className="h-3 w-3" /></span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('line-clamp-2 text-base leading-snug', n.readAt ? 'text-ink-2' : 'font-semibold')}>{n.title}</span>
          {n.body && <span className="mt-0.5 block truncate text-sm text-muted">{n.body}</span>}
          <span className="mt-0.5 block text-xs text-muted">{timeAgo(n.createdAt)}</span>
        </span>
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full bg-alert transition-transform duration-200', n.readAt && 'scale-0')} role={n.readAt ? undefined : 'img'} aria-label={n.readAt ? undefined : tr('Not read yet')} />
      </button>
    </li>
  );
}

export function BellButton({ news, onClick, className }: { news: boolean; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-haspopup="dialog" aria-label={news ? `${tr('Notifications')} (${tr('New').toLowerCase()})` : tr('Notifications')}
      className={cn('touch-press relative flex items-center justify-center rounded-xl hover:bg-hover', className)}>
      <Bell className="h-[22px] w-[22px]" strokeWidth={1.9} />
      <NewDot show={news} className="absolute right-2.5 top-2.5 ring-2 ring-canvas lg:right-2 lg:top-1.5" />
    </button>
  );
}

/** Behind the bell: a full page that slides in on a phone, a panel under the bell on a computer. */
export function NotificationPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const me = useMe();
  const count = useUnreadCount();
  const read = useMarkRead();
  const close = () => onOpenChange(false);
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="notif-veil fixed inset-0 z-40 bg-black/25 lg:bg-transparent" />
        <D.Content aria-describedby={undefined}
          className="notif-panel fixed inset-0 z-40 flex flex-col bg-canvas pt-[env(safe-area-inset-top)] focus:outline-none lg:inset-auto lg:right-3 lg:top-12 lg:max-h-[min(680px,calc(100svh-64px))] lg:w-[420px] lg:rounded-2xl lg:border lg:border-line lg:shadow-float">
          <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line/60 pl-5 pr-2">
            <D.Title className="headline flex-1 text-lg">{tr('Notifications')}</D.Title>
            {count > 0 && <button type="button" onClick={() => read.mutate(undefined)} className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-teal-700 hover:bg-hover"><CheckCheck className="h-4 w-4" />{tr('Mark all read')}</button>}
            <D.Close className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-hover hover:text-ink lg:h-10 lg:w-10" aria-label={tr('Close')}><X className="h-5 w-5" /></D.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-4">
            {me.role === 'ADMIN' && <SignupApprovals />}
            <NotificationList onOpen={close} />
          </div>
          <Link href="/inbox" onClick={close} className="hidden h-11 shrink-0 items-center justify-center border-t border-line/60 text-sm font-medium text-teal-700 hover:bg-hover lg:flex lg:rounded-b-2xl">{tr('Open the full page')}</Link>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
