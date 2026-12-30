'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, ViewTransition, type CSSProperties, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Search } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { Task, User } from '@/lib/types';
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
import { UploadTray } from './upload-tray';
import { PasswordGate } from './password-gate';
import { ProfileGate } from './profile-gate';
import { TermsGate } from './terms-gate';
import { usePushLinks } from './push-notifications';
import { ShellContext } from './shell-context';
import { CreateSheet, InstallBanner, MobileTabBar, TAB_ORDER, tabOf } from './mobile-nav';
import { tr } from '@/lib/i18n';
import { AssistantProvider } from './assistant-conversation';
import { Welcome } from './welcome';
import { BellButton, NotificationPanel, useSeenPage, useUnread } from './notifications';
import { WhatsNew } from './whats-new';
import { useSeen } from '@/lib/away';
import { forgetThisDevice } from '@/lib/push';
import { useSmoothWheel } from '@/lib/smooth-wheel';
import { smallScreen, usePhoneBars } from '@/lib/phone-bars';
import { clearSaved, keepSaved, restoreSaved } from '@/lib/saved-cache';
import { useWarmUp } from '@/lib/warm-up';

// Dialogs load after the first page is up (or when first opened), so the app itself starts faster.
const NewDeliveryDialog = dynamic(() => import('./new-delivery-dialog').then((m) => m.NewDeliveryDialog), { ssr: false });
const CommandPalette = dynamic(() => import('./command-palette').then((m) => m.CommandPalette), { ssr: false });
const ShortcutsDialog = dynamic(() => import('./shortcuts-dialog').then((m) => m.ShortcutsDialog), { ssr: false });
const CreateTaskDialog = dynamic(() => import('./tasks/create-task-dialog').then((m) => m.CreateTaskDialog), { ssr: false });
const NewMessageDialog = dynamic(() => import('./chat/new-message-dialog').then((m) => m.NewMessageDialog), { ssr: false });
const loadDialogs = () => { void import('./new-delivery-dialog'); void import('./command-palette'); void import('./tasks/create-task-dialog'); void import('./chat/new-message-dialog'); };

/** Mounts something the first time it opens, and keeps it from then on. */
function Once({ open, children }: { open: boolean; children: ReactNode }) {
  const opened = useRef(false);
  if (open) opened.current = true;
  return opened.current ? children : null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  // Open with last time's Today; everything on it refreshes right after. (Not during the first render:
  // the page the server sent has to match.)
  useLayoutEffect(() => { restoreSaved(qc); return keepSaved(qc); }, [qc]);
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('/auth/me'), retry: false });

  // Not signed in (or session expired) → go to the login page instead of spinning forever.
  // Only a real "not signed in" goes to the login page. A server or network failure is not a
  // wrong password: say so and let people retry instead of bouncing them to sign-in.
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (signedOut) clearSaved();
    if (signedOut) void forgetThisDevice().catch(() => undefined); // nobody signed in: nothing to notify
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  if (me.isError && !signedOut && !me.data) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-frame p-6">
        <title>CreaNova Hub</title>
        <ErrorState what="CreaNova Hub" error={me.error} retry={() => me.refetch()} homeLink={false} className="w-full max-w-md bg-card" />
      </div>
    );
  }
  if (me.isLoading || !me.data) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-frame">
        <title>CreaNova Hub</title>
        <Spinner />
      </div>
    );
  }
  if (me.data.mustChangePassword) return <PasswordGate user={me.data} />;
  if (me.data.needsProfile) return <ProfileGate user={me.data} />;
  if (me.data.needsTerms) return <TermsGate />;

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
  // Between two phone tabs the pages move in the order of the tabs; everything else lies one level deeper.
  const [phone] = useState(smallScreen);
  const depth = phone && TAB_ORDER.includes(pathname) ? 0 : pathname.split('/').filter(Boolean).length;
  const last = useRef({ pathname, depth, enter: phone ? 'first' : 'page' });
  const trail = useRef([pathname]); // where the back arrow leads
  if (last.current.pathname !== pathname) {
    const step = Math.sign(depth - last.current.depth);
    const [from, to] = [TAB_ORDER.indexOf(last.current.pathname), TAB_ORDER.indexOf(pathname)];
    const enter = from >= 0 && to >= 0 ? (to > from ? 'tab-next' : 'tab-prev') : step > 0 ? 'page-forward' : step < 0 ? 'page-back' : 'page';
    last.current = { pathname, depth, enter };
    if (trail.current.at(-2) === pathname) trail.current.pop(); else trail.current.push(pathname);
  }
  // The page that leaves was rendered before we knew the direction: globals.css reads it here.
  useLayoutEffect(() => { document.documentElement.dataset.nav = last.current.enter; }, [pathname]);
  // Chat and the studio pages have their own list or tabs that must stay still while the inside changes.
  const area = pathname.split('/')[1];
  const pageKey = area === 'chat' || area === 'admin' ? area : pathname;
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [task, setTask] = useState<{ open: boolean; projectId?: string; status?: any }>({ open: false });
  const [message, setMessage] = useState<{ open: boolean; mode?: 'dm' | 'channel' }>({ open: false });
  const [delivery, setDelivery] = useState<{ open: boolean; projectId?: string; task?: DeliveryTask; draft?: DeliveryDraft }>({ open: false });
  const [createOpen, setCreateOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  usePhoneBars(pathname);
  const isAdmin = user.role === 'ADMIN';
  useLiveEvents(true);
  useSeen(user.id);
  useSmoothWheel();
  useWarmUp(loadDialogs);

  const unread = useUnread();
  useSeenPage(pathname, unread.count);
  const approvals = useQuery({ queryKey: ['access', 'count'], queryFn: () => api<{ count: number }>('/access/pending-count'), enabled: isAdmin, refetchInterval: 30_000 });
  const bellNews = unread.count > 0 || (isAdmin && !!approvals.data?.count);
  const unreadChat = useQuery({ queryKey: ['chat', 'unread'], queryFn: () => api<{ count: number }>('/chat/unread'), refetchInterval: 120_000 });
  const news = { projects: unread.projects > 0, chat: !!unreadChat.data?.count, tasks: unread.tasks > 0 };
  // A tapped notification opens a page, so nothing may stay on top of it. Forms stay: they can hold something half written.
  usePushLinks(unread.count + (unreadChat.data?.count ?? 0), () => { setBellOpen(false); setSearchOpen(false); setHelpOpen(false); setCreateOpen(false); });

  useGlobalShortcuts({
    createTask: () => setTask({ open: true }),
    newDelivery: () => setDelivery({ open: true }),
    newMessage: () => setMessage({ open: true, mode: 'dm' }),
    showHelp: () => setHelpOpen(true),
  });

  const fullBleed = pathname.startsWith('/chat') || pathname === '/assistant';
  // inside a conversation on a phone: full screen, no app header / tab bar (the conversation has its own)
  const inConversation = /^\/chat\/[^/]+/.test(pathname);
  const titles: Record<string, string> = { '/': tr('Today'), '/chat': tr('Chat'), '/tasks': tr('Tasks'), '/inbox': tr('Notifications'), '/projects': tr('Projects'), '/calendar': tr('Calendar'), '/library': tr('Files'), '/team': tr('Team'), '/help': tr('Help'), '/settings': tr('Settings'), '/admin': tr('Manage studio'), '/deliveries': tr('Review'), '/u': tr('Profile'), '/you': tr('You') };
  const goBack = () => {
    if (trail.current.length > 1) router.back();
    else router.push(pathname.split('/').filter(Boolean).length > 1 && titles[`/${area}`] && !['deliveries', 'u'].includes(area) ? `/${area}` : tabOf(pathname)); // opened from a link
  };
  const mobileTitle = titles[pathname] ?? titles['/' + pathname.split('/')[1]] ?? 'CreaNova Hub';

  const pageClass = fullBleed ? 'h-full' : 'mx-auto max-w-[1120px] px-4 py-6 md:px-8 md:py-10';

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

  // Stable values: opening a dialog must not redraw the page behind it.
  const shell = useMemo(() => ({
    openSearch: () => setSearchOpen(true),
    createTask: (projectId?: string, status?: Task['status']) => setTask({ open: true, projectId, status }),
    newMessage: (mode: 'dm' | 'channel' = 'dm') => setMessage({ open: true, mode }),
  }), []);
  const deliveryActions = useMemo(() => ({ openDelivery: (projectId?: string, task?: DeliveryTask, draft?: DeliveryDraft) => setDelivery({ open: true, projectId, task, draft }) }), []);

  const sidebar = (
    <Sidebar user={user} news={news} onSearch={() => setSearchOpen(true)}
      create={{ delivery: () => setDelivery({ open: true }), task: () => setTask({ open: true }), message: () => setMessage({ open: true, mode: 'dm' }) }} />
  );

  return (
    <ShellContext.Provider value={shell}>
      <DeliveryContext.Provider value={deliveryActions}>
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
            <header style={{ viewTransitionName: 'app-top' }} className="glass phone-top safe-top sticky top-0 z-20 border-b lg:hidden">
              <div className="flex h-14 items-center gap-1 px-2">
                {!TAB_ORDER.includes(pathname) && <button onClick={goBack} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label={tr('Back')}><ChevronLeft className="h-6 w-6" /></button>}
                {pathname === '/'
                  ? <span className="flex flex-1 items-center gap-2.5 truncate pl-2 text-lg font-semibold tracking-tight"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-teal-500"><img src="/logo-white.svg" alt="" className="h-5 w-5" /></span>CreaNova</span>
                  : <span className={cn('flex-1 truncate text-lg font-semibold tracking-tight', TAB_ORDER.includes(pathname) && 'pl-2')}>{mobileTitle}</span>}
                <button onClick={() => setSearchOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label={tr('Search')}><Search className="h-5 w-5" /></button>
                <BellButton news={bellNews} onClick={() => setBellOpen(true)} className="h-11 w-11" />
              </div>
            </header>
          )}

          <main className="lg:pb-2 lg:pr-2">
            <div style={{ viewTransitionName: 'app-bell' }} className="sticky top-0 z-20 hidden h-11 items-center justify-end bg-frame pr-1 lg:flex">
              <BellButton news={bellNews} onClick={() => setBellOpen(true)} className="h-9 w-10" />
            </div>
            <div className={cn('overflow-x-clip bg-canvas lg:rounded-xl lg:border lg:border-line',
              fullBleed
                ? inConversation
                  ? 'h-[100dvh] overflow-hidden lg:h-[calc(100svh-52px)]'
                  : 'h-[calc(100dvh-56px-env(safe-area-inset-top))] overflow-hidden pb-tabbar lg:pb-0 lg:h-[calc(100svh-52px)]'
                : 'min-h-[calc(100svh-56px)] pb-tabbar lg:min-h-[calc(100svh-52px)] lg:pb-0')}>
              {phone
                ? <div key={pageKey} data-enter={last.current.enter} className={cn('page-in', pageClass)}>{children}</div>
                : <ViewTransition key={pageKey} enter={last.current.enter} exit="page" default="none"><div className={pageClass}>{children}</div></ViewTransition>}
            </div>
          </main>
        </div>
        <Once open={delivery.open}><NewDeliveryDialog key={delivery.task?.id ?? delivery.draft?.title ?? 'standalone'} task={delivery.task} draft={delivery.draft} open={delivery.open} projectId={delivery.projectId} onOpenChange={(open) => setDelivery((d) => ({ ...d, open }))} /></Once>
        <Once open={task.open}><CreateTaskDialog open={task.open} projectId={task.projectId} status={task.status} onOpenChange={(open) => setTask((t) => ({ ...t, open }))} /></Once>
        <Once open={message.open}><NewMessageDialog key={message.mode} open={message.open} mode={message.mode} onOpenChange={(open) => setMessage((m) => ({ ...m, open }))} /></Once>
        <Once open={searchOpen}><CommandPalette open={searchOpen} onOpenChange={setSearchOpen} /></Once>
        <Once open={helpOpen}><ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} /></Once>
        <UploadTray />
        <WhatsNew userId={user.id} hidden={bellOpen || inConversation} openBell={() => setBellOpen(true)} />
        <NotificationPanel open={bellOpen} onOpenChange={setBellOpen} />
        {!inConversation && (
          <>
            <MobileTabBar news={news} onCreate={() => setCreateOpen(true)} />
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
