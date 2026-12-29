'use client';
import { useEffect, useLayoutEffect, useRef, useState, ViewTransition, type CSSProperties, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Menu as MenuIcon, Search, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { User } from '@/lib/types';
import { SessionContext } from '@/lib/session';
import { UploadProvider } from '@/lib/uploads';
import { SocketProvider } from '@/lib/socket';
import { useLiveEvents } from '@/lib/live';
import { useGlobalShortcuts } from '@/lib/shortcuts';
import { cn } from '@/lib/utils';
import { ErrorState, Spinner } from './ui/misc';
import { ConnectionBanner } from './connection-banner';
import { Sidebar } from './sidebar';
import { DeliveryContext, type DeliveryDraft, type DeliveryTask } from './delivery-context';
import { NewDeliveryDialog } from './new-delivery-dialog';
import { CommandPalette } from './command-palette';
import { UploadTray } from './upload-tray';
import { PasswordGate } from './password-gate';
import { ShortcutsDialog } from './shortcuts-dialog';
import { CreateTaskDialog } from './tasks/create-task-dialog';
import { NewMessageDialog } from './chat/new-message-dialog';
import { ShellContext } from './shell-context';
import { CreateSheet, InstallBanner, MobileTabBar, TAB_ORDER } from './mobile-nav';
import { tr } from '@/lib/i18n';
import { AssistantProvider } from './assistant-conversation';
import { Welcome } from './welcome';
import { BellButton, NotificationPanel, useUnreadCount } from './notifications';
import { useSeen } from '@/lib/away';
import { useSmoothWheel } from '@/lib/smooth-wheel';

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('/auth/me'), retry: false });

  // Not signed in (or session expired) → go to the login page instead of spinning forever.
  // Only a real "not signed in" goes to the login page. A server or network failure is not a
  // wrong password: say so and let people retry instead of bouncing them to sign-in.
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  if (me.isError && !signedOut && !me.data) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-frame p-6">
        <ErrorState what="CreaNova Hub" error={me.error} retry={() => me.refetch()} homeLink={false} className="w-full max-w-md bg-card" />
      </div>
    );
  }
  if (me.isLoading || !me.data) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-frame">
        <Spinner />
      </div>
    );
  }
  if (me.data.mustChangePassword) return <PasswordGate user={me.data} />;

  return (
    <SessionContext.Provider value={me.data}>
      <SocketProvider>
        <ConnectionBanner />
        <Welcome />
        <UploadProvider>
          <AssistantProvider key={me.data.id}><Shell user={me.data}>{children}</Shell></AssistantProvider>
        </UploadProvider>
      </SocketProvider>
    </SessionContext.Provider>
  );
}

function Shell({ user, children }: { user: User; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  // Which way did we go? Deeper pages arrive from the right, coming back from the left, side steps just fade.
  // Between two phone tabs the pages slide side by side, in the order of the tabs.
  const depth = pathname.split('/').filter(Boolean).length;
  const last = useRef({ pathname, depth, enter: 'page' });
  if (last.current.pathname !== pathname) {
    const step = Math.sign(depth - last.current.depth);
    const [from, to] = [TAB_ORDER.indexOf(last.current.pathname), TAB_ORDER.indexOf(pathname)];
    const enter = from >= 0 && to >= 0 ? (to > from ? 'tab-next' : 'tab-prev') : step > 0 ? 'page-forward' : step < 0 ? 'page-back' : 'page';
    last.current = { pathname, depth, enter };
  }
  // The page that leaves was rendered before we knew the direction: globals.css reads it here.
  useLayoutEffect(() => { document.documentElement.dataset.nav = last.current.enter; }, [pathname]);
  // Chat and the studio pages have their own list or tabs that must stay still while the inside changes.
  const area = pathname.split('/')[1];
  const pageKey = area === 'chat' || area === 'admin' ? area : pathname;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [task, setTask] = useState<{ open: boolean; projectId?: string; status?: any }>({ open: false });
  const [message, setMessage] = useState<{ open: boolean; mode?: 'dm' | 'channel' }>({ open: false });
  const [delivery, setDelivery] = useState<{ open: boolean; projectId?: string; task?: DeliveryTask; draft?: DeliveryDraft }>({ open: false });
  const [createOpen, setCreateOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [tucked, setTucked] = useState(false); // phone bars step aside while you read down, and return on the way up
  const [bellOpen, setBellOpen] = useState(false);
  useEffect(() => {
    let turn = window.scrollY;
    setTucked(false);
    const onScroll = () => {
      // stay inside the page: a phone's bounce at either end is not a change of direction
      const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
      setScrolled(y > 4);
      if (y < 72) setTucked(false);
      else if (Math.abs(y - turn) < 8) return;
      else setTucked(y > turn);
      turn = y;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);
  const isAdmin = user.role === 'ADMIN';
  useLiveEvents(true);
  useSeen(user.id);
  useSmoothWheel();

  const unreadInbox = useUnreadCount();
  const approvals = useQuery({ queryKey: ['access', 'count'], queryFn: () => api<{ count: number }>('/access/pending-count'), enabled: isAdmin, refetchInterval: 30_000 });
  const inboxCount = unreadInbox + (isAdmin ? approvals.data?.count ?? 0 : 0);
  const unreadChat = useQuery({ queryKey: ['chat', 'unread'], queryFn: () => api<{ count: number }>('/chat/unread'), refetchInterval: 120_000 });
  const myOpen = useQuery({ queryKey: ['tasks', 'count-mine'], queryFn: () => api<unknown[]>('/tasks?assignee=me&open=1').then((r) => r.length), refetchInterval: 300_000 });

  useEffect(() => setMobileOpen(false), [pathname]);
  useGlobalShortcuts({
    createTask: () => setTask({ open: true }),
    newDelivery: () => setDelivery({ open: true }),
    newMessage: () => setMessage({ open: true, mode: 'dm' }),
    showHelp: () => setHelpOpen(true),
  });

  const fullBleed = pathname.startsWith('/chat') || pathname === '/assistant';
  // inside a conversation on a phone: full screen, no app header / tab bar (the conversation has its own)
  const inConversation = /^\/chat\/[^/]+/.test(pathname);
  const titles: Record<string, string> = { '/': tr('Today'), '/chat': tr('Chat'), '/tasks': tr('Tasks'), '/inbox': tr('Notifications'), '/projects': tr('Projects'), '/calendar': tr('Calendar'), '/library': tr('Files'), '/team': tr('Team'), '/help': tr('Help'), '/settings': tr('Settings'), '/admin': tr('Manage studio'), '/deliveries': tr('Review'), '/u': tr('Profile') };
  const mobileTitle = titles[pathname] ?? titles['/' + pathname.split('/')[1]] ?? 'CreaNova Hub';

  const [width, setWidth] = useState(240);
  const [dragging, setDragging] = useState(false);
  const clampWidth = (value: number) => Math.max(200, Math.min(360, value));
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('cnh-sidebar-width'));
      if (saved >= 200 && saved <= 360) setWidth(saved);
    } catch {}
  }, []);
  function saveWidth(value: number) {
    setWidth(value);
    try { localStorage.setItem('cnh-sidebar-width', String(value)); } catch {}
  }

  const sidebar = (
    <Sidebar user={user} counts={{ tasks: myOpen.data, chat: unreadChat.data?.count }} onSearch={() => setSearchOpen(true)}
      create={{ delivery: () => setDelivery({ open: true }), task: () => setTask({ open: true }), message: () => setMessage({ open: true, mode: 'dm' }) }} />
  );

  return (
    <ShellContext.Provider value={{ openSearch: () => setSearchOpen(true), createTask: (projectId, status) => setTask({ open: true, projectId, status }), newMessage: (mode = 'dm') => setMessage({ open: true, mode }) }}>
      <DeliveryContext.Provider value={{ openDelivery: (projectId, task, draft) => setDelivery({ open: true, projectId, task, draft }) }}>
        <div className="studio-shell min-h-svh bg-frame" data-dragging={dragging}
          style={{ '--sidebar-width': width + 'px' } as CSSProperties}>
          <div className="desktop-sidebar fixed inset-y-0 left-0 z-30 hidden lg:block" style={{ viewTransitionName: 'app-nav' }}>
            {sidebar}
            <div role="separator" aria-orientation="vertical" aria-label={tr('Resize sidebar')} tabIndex={0}
              aria-valuemin={200} aria-valuemax={360} aria-valuenow={width} title={tr('Drag to resize or use the arrow keys')}
              className="sidebar-resizer absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(true);
              }}
              onPointerMove={(e) => { if (dragging) setWidth(clampWidth(e.clientX)); }}
              onPointerUp={(e) => { if (dragging) saveWidth(clampWidth(e.clientX)); }}
              onLostPointerCapture={() => setDragging(false)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                saveWidth(e.key === 'Home' ? 200 : e.key === 'End' ? 360 : clampWidth(width + (e.key === 'ArrowRight' ? 10 : -10)));
              }} />
          </div>

          {/* Mobile top bar */}
          {!inConversation && (
            <header style={{ viewTransitionName: 'app-top' }} className={cn('glass safe-top sticky top-0 z-20 border-b transition-[border-color,box-shadow,translate] duration-300 ease-out focus-within:translate-y-0 lg:hidden', tucked && '-translate-y-full', scrolled ? 'border-line/50 shadow-[0_10px_24px_-18px_rgb(0_0_0/0.45)]' : 'border-transparent')}>
              <div className="flex h-14 items-center gap-1 px-2">
                <button onClick={() => setMobileOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label={tr('Open menu')}><MenuIcon className="h-5 w-5" /></button>
                <span className="flex flex-1 items-center gap-2 truncate text-lg font-semibold tracking-tight">{mobileTitle}</span>
                <button onClick={() => setSearchOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label={tr('Search')}><Search className="h-5 w-5" /></button>
                <BellButton count={inboxCount} onClick={() => setBellOpen(true)} className="h-11 w-11" />
              </div>
            </header>
          )}
          {mobileOpen && (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
              <div className="absolute inset-y-0 left-0 animate-fade-up shadow-float">{sidebar}</div>
              <button onClick={() => setMobileOpen(false)} className="absolute left-[252px] top-3 rounded-lg bg-card p-2.5 shadow" aria-label={tr('Close menu')}><X className="h-5 w-5" /></button>
            </div>
          )}

          <main className="lg:pb-2 lg:pr-2">
            <div style={{ viewTransitionName: 'app-bell' }} className="sticky top-0 z-20 hidden h-11 items-center justify-end bg-frame pr-1 lg:flex">
              <BellButton count={inboxCount} onClick={() => setBellOpen(true)} className="h-9 w-10" />
            </div>
            <div className={cn('overflow-x-clip bg-canvas lg:rounded-xl lg:border lg:border-line',
              fullBleed
                ? inConversation
                  ? 'h-[100dvh] overflow-hidden lg:h-[calc(100svh-52px)]'
                  : 'h-[calc(100dvh-56px-env(safe-area-inset-top))] overflow-hidden pb-tabbar lg:pb-0 lg:h-[calc(100svh-52px)]'
                : 'min-h-[calc(100svh-56px)] pb-tabbar lg:min-h-[calc(100svh-52px)] lg:pb-0')}>
              <ViewTransition key={pageKey} enter={last.current.enter} exit="page" default="none">
                <div className={fullBleed ? 'h-full' : 'mx-auto max-w-[1120px] px-4 py-6 md:px-8 md:py-10'}>
                  {children}
                </div>
              </ViewTransition>
            </div>
          </main>
        </div>
        <NewDeliveryDialog key={delivery.task?.id ?? delivery.draft?.title ?? 'standalone'} task={delivery.task} draft={delivery.draft} open={delivery.open} projectId={delivery.projectId} onOpenChange={(open) => setDelivery((d) => ({ ...d, open }))} />
        <CreateTaskDialog open={task.open} projectId={task.projectId} status={task.status} onOpenChange={(open) => setTask((t) => ({ ...t, open }))} />
        <NewMessageDialog key={message.mode} open={message.open} mode={message.mode} onOpenChange={(open) => setMessage((m) => ({ ...m, open }))} />
        <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
        <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
        <UploadTray />
        <NotificationPanel open={bellOpen} onOpenChange={setBellOpen} />
        {!inConversation && (
          <>
            <MobileTabBar chatUnread={unreadChat.data?.count} tucked={tucked} myOpen={myOpen.data} onCreate={() => setCreateOpen(true)} />
            <InstallBanner />
          </>
        )}
        <CreateSheet open={createOpen} onOpenChange={setCreateOpen} actions={{
          delivery: () => setDelivery({ open: true }),
          task: () => setTask({ open: true }),
          message: () => setMessage({ open: true, mode: 'dm' }),
          upload: () => router.push('/library?upload=1'),
        }} />
      </DeliveryContext.Provider>
    </ShellContext.Provider>
  );
}
