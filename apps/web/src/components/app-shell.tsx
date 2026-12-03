'use client';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Smartphone, Activity, BookOpen, CalendarDays, ChevronDown, CircleUserRound, FolderKanban, HardDrive, Inbox, Keyboard, LayoutDashboard, ListChecks, LogOut, Menu as MenuIcon,
  MessagesSquare, Monitor, Moon, Newspaper, PenSquare, Search, Settings, Sun, Users, X,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { User } from '@/lib/types';
import { SessionContext } from '@/lib/session';
import { useTheme, type ThemePref } from '@/lib/theme';
import { UploadProvider } from '@/lib/uploads';
import { SocketProvider } from '@/lib/socket';
import { useLiveEvents } from '@/lib/live';
import { useGlobalShortcuts } from '@/lib/shortcuts';
import { cn } from '@/lib/utils';
import { Avatar, ErrorState, Spinner } from './ui/misc';
import { ConnectionBanner } from './connection-banner';
import { Menu, MenuItem, MenuSeparator } from './ui/menu';
import { DeliveryContext, type DeliveryTask } from './delivery-context';
import { NewDeliveryDialog } from './new-delivery-dialog';
import { CommandPalette } from './command-palette';
import { UploadTray } from './upload-tray';
import { PasswordGate } from './password-gate';
import { ShortcutsDialog } from './shortcuts-dialog';
import { CreateTaskDialog } from './tasks/create-task-dialog';
import { NewMessageDialog } from './chat/new-message-dialog';
import { ShellContext } from './shell-context';
import { CreateSheet, InstallBanner, MobileTabBar } from './mobile-nav';
import { tr } from '@/lib/i18n';
import { AssistantLauncher } from './assistant-launcher';
import { AssistantProvider } from './assistant-conversation';
import { NotificationBell } from './notification-bell';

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
  const pageContent = useRef<HTMLDivElement>(null);
  const previousPath = useRef(pathname);

  useLayoutEffect(() => {
    const from = previousPath.current;
    previousPath.current = pathname;
    const content = pageContent.current;
    if (from === pathname || !content || !content.animate) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return;
    // A phone's chat back gesture already reveals the conversation list beneath it.
    if (pathname === '/chat' && from.startsWith('/chat/') && window.matchMedia('(max-width: 767px)').matches) return;

    const depthChange = pathname.split('/').filter(Boolean).length - from.split('/').filter(Boolean).length;
    const entry = depthChange ? `translateX(${Math.sign(depthChange) * 14}px)` : 'translateY(6px)';
    const animation = content.animate(
      [{ opacity: 0.42, transform: entry }, { opacity: 1, transform: 'none' }],
      { duration: 260, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    );
    const stop = () => animation.cancel();
    motion.addEventListener('change', stop);
    return () => {
      motion.removeEventListener('change', stop);
      stop();
    };
  }, [pathname]);
  const qc = useQueryClient();
  const { pref, setPref } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [task, setTask] = useState<{ open: boolean; projectId?: string; status?: any }>({ open: false });
  const [message, setMessage] = useState<{ open: boolean; mode?: 'dm' | 'channel' }>({ open: false });
  const [delivery, setDelivery] = useState<{ open: boolean; projectId?: string; task?: DeliveryTask }>({ open: false });
  const [createOpen, setCreateOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);
  const isAdmin = user.role === 'ADMIN';
  useLiveEvents(true);

  const unreadInbox = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => api<{ count: number }>('/notifications/unread-count'), refetchInterval: 120_000 });
  const approvals = useQuery({ queryKey: ['access', 'count'], queryFn: () => api<{ count: number }>('/access/pending-count'), enabled: isAdmin, refetchInterval: 30_000 });
  const inboxCount = (unreadInbox.data?.count ?? 0) + (isAdmin ? approvals.data?.count ?? 0 : 0);
  const unreadChat = useQuery({ queryKey: ['chat', 'unread'], queryFn: () => api<{ count: number }>('/chat/unread'), refetchInterval: 120_000 });
  const myOpen = useQuery({ queryKey: ['tasks', 'count-mine'], queryFn: () => api<unknown[]>('/tasks?assignee=me&open=1').then((r) => r.length), refetchInterval: 300_000 });

  useEffect(() => setMobileOpen(false), [pathname]);
  useGlobalShortcuts({
    createTask: () => setTask({ open: true }),
    newDelivery: () => setDelivery({ open: true }),
    newMessage: () => setMessage({ open: true, mode: 'dm' }),
    showHelp: () => setHelpOpen(true),
  });

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));
  const fullBleed = pathname.startsWith('/chat') || pathname === '/assistant';
  // inside a conversation on a phone: full screen, no app header / tab bar (the conversation has its own)
  const inConversation = /^\/chat\/[^/]+/.test(pathname);
  const titles: Record<string, string> = { '/': tr('Feed'), '/chat': tr('Chat'), '/tasks': tr('My work'), '/inbox': tr('Inbox'), '/projects': tr('Projects'), '/calendar': tr('Calendar'), '/library': tr('My library'), '/team': tr('Team'), '/help': tr('Help'), '/settings': tr('Settings'), '/admin': tr('Dashboard'), '/deliveries': tr('Review'), '/u': tr('Profile') };
  const mobileTitle = titles[pathname] ?? titles['/' + pathname.split('/')[1]] ?? 'CreaNova Hub';

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }

  const themes: { key: ThemePref; label: string; icon: ReactNode }[] = [
    { key: 'light', label: tr('Light'), icon: <Sun /> },
    { key: 'dark', label: tr('Dark'), icon: <Moon /> },
    { key: 'system', label: tr('Match my device'), icon: <Monitor /> },
  ];

  const [width, setWidth] = useState(240);
  const [compact, setCompact] = useState(false);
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
    <aside className="flex h-full w-[240px] flex-col overflow-y-auto bg-frame px-2.5 pb-3 pt-3 text-sm">
      {/* Workspace header */}
      <div className="mb-3 flex items-center gap-1">
        <Menu
          align="start"
          trigger={
            <button className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-hover">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-teal-500"><img src="/logo-white.svg" alt="" className="h-4 w-4" /></span>
              <span className="truncate font-semibold">CreaNova Hub</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" />
            </button>
          }
        >
          <div className="px-3 pb-2 pt-1">
            <p className="text-sm font-semibold">{user.name}</p>
            <p className="text-xs text-muted">{user.email}</p>
          </div>
          <MenuSeparator />
          <MenuItem icon={<CircleUserRound />} onSelect={() => router.push(`/u/${user.username}`)}>{tr('My portfolio')}</MenuItem>
          <MenuItem icon={<Settings />} onSelect={() => router.push('/settings')}>{tr('Settings')}</MenuItem>
          <MenuItem icon={<Keyboard />} onSelect={() => setHelpOpen(true)}>{tr('Keyboard shortcuts')}</MenuItem>
          <MenuSeparator />
          <div className="px-3 pb-1 pt-1.5 text-[.75rem] font-semibold uppercase tracking-wider text-faint">{tr('Appearance')}</div>
          {themes.map((t) => (
            <MenuItem key={t.key} icon={t.icon} onSelect={() => setPref(t.key)}>
              <span className="flex-1">{t.label}</span>
              {pref === t.key && <span className="h-2 w-2 rounded-full bg-teal-500" />}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem icon={<LogOut />} onSelect={logout} danger>{tr('Sign out')}</MenuItem>
        </Menu>
        <NotificationBell />
        <button onClick={() => setSearchOpen(true)} className="rounded-lg p-2 text-muted hover:bg-hover hover:text-ink" aria-label={tr('Search (⌘K)')} title={tr('Search  ⌘K')}><Search className="h-4 w-4" /></button>
        <button onClick={() => setDelivery({ open: true })} className="rounded-lg bg-action p-2 text-action-ink shadow-sm ring-1 ring-inset ring-action-ink/10 hover:bg-action-hover" aria-label={tr('New delivery (D)')} title={tr('New delivery  D')}><PenSquare className="h-4 w-4" /></button>
      </div>

      <nav className="space-y-px">
        <NavLink href="/" label={tr('Feed')} icon={Newspaper} active={isActive('/')} />
        <NavLink href="/tasks" label={tr('My work')} icon={ListChecks} active={isActive('/tasks')} count={myOpen.data} />
        <NavLink href="/inbox" label={tr('Inbox')} icon={Inbox} active={isActive('/inbox')} count={inboxCount} accent />
        <NavLink href="/chat" label={tr('Chat')} icon={MessagesSquare} active={isActive('/chat')} count={unreadChat.data?.count} accent />
      </nav>

      <p className="mb-1 mt-5 px-2 text-[.75rem] font-medium text-faint">{tr('Workspace')}</p>
      <nav className="space-y-px">
        <NavLink href="/projects" label={tr('Projects')} icon={FolderKanban} active={isActive('/projects')} />
        <NavLink href="/calendar" label={tr('Calendar')} icon={CalendarDays} active={isActive('/calendar')} />
        <NavLink href="/library" label={tr('My library')} icon={HardDrive} active={isActive('/library')} />
        <NavLink href="/team" label={tr('Team')} icon={Users} active={isActive('/team') || pathname.startsWith('/u/')} />
      </nav>

      {isAdmin && (
        <>
          <p className="mb-1 mt-5 px-2 text-[.75rem] font-medium text-faint">{tr('Admin')}</p>
          <nav className="space-y-px">
            <NavLink href="/admin" label={tr('Dashboard')} icon={LayoutDashboard} active={pathname === '/admin'} />
            <NavLink href="/admin/members" label={tr('Members')} icon={Users} active={isActive('/admin/members')} />
            <NavLink href="/admin/activity" label={tr('Activity log')} icon={Activity} active={isActive('/admin/activity')} />
          </nav>
        </>
      )}

      <div className="mt-auto space-y-px">
        <NavLink href="/install" label={tr('Install on phone')} icon={Smartphone} active={false} />
        <NavLink href="/help" label={tr('Help & docs')} icon={BookOpen} active={isActive('/help')} />
        <Link href={`/u/${user.username}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover">
          <Avatar user={user} size={22} />
          <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
          <span className="eyebrow text-[.75rem] text-faint">{isAdmin ? tr('admin') : tr('member')}</span>
        </Link>
      </div>
    </aside>
  );

  return (
    <ShellContext.Provider value={{ openSearch: () => setSearchOpen(true), createTask: (projectId, status) => setTask({ open: true, projectId, status }), newMessage: (mode = 'dm') => setMessage({ open: true, mode }) }}>
      <DeliveryContext.Provider value={{ openDelivery: (projectId, task) => setDelivery({ open: true, projectId, task }) }}>
        <div className="studio-shell min-h-svh bg-frame" data-compact={compact} data-dragging={dragging}
          style={{ '--sidebar-width': width + 'px' } as CSSProperties}>
          <div className="desktop-sidebar fixed inset-y-0 left-0 z-30 hidden lg:block">
            {sidebar}
            <div role="separator" aria-orientation="vertical" aria-label={tr('Resize sidebar')} tabIndex={0}
              aria-valuemin={200} aria-valuemax={360} aria-valuenow={width} title={tr('Drag to resize or use the arrow keys')}
              className="sidebar-resizer absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                setCompact(false);
                setDragging(true);
              }}
              onPointerMove={(e) => { if (dragging) setWidth(clampWidth(e.clientX)); }}
              onPointerUp={(e) => { if (dragging) saveWidth(clampWidth(e.clientX)); }}
              onLostPointerCapture={() => setDragging(false)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                setCompact(false);
                saveWidth(e.key === 'Home' ? 200 : e.key === 'End' ? 360 : clampWidth(width + (e.key === 'ArrowRight' ? 10 : -10)));
              }} />
          </div>

          {/* Mobile top bar */}
          {!inConversation && (
            <header className={cn('glass safe-top sticky top-0 z-20 border-b transition-[border-color,box-shadow] duration-200 lg:hidden', scrolled ? 'border-line/50 shadow-[0_10px_24px_-18px_rgb(0_0_0/0.45)]' : 'border-transparent')}>
              <div className="flex h-14 items-center gap-1 px-2">
                <button onClick={() => setMobileOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label={tr('Open menu')}><MenuIcon className="h-5 w-5" /></button>
                <span className="flex flex-1 items-center gap-2 truncate text-lg font-semibold tracking-tight">{mobileTitle}</span>
                <NotificationBell variant="bar" />
                <button onClick={() => setSearchOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label={tr('Search')}><Search className="h-5 w-5" /></button>
                <Link href={`/u/${user.username}`} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl" aria-label={tr('My profile')}><Avatar user={user} size={30} /></Link>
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

          <main onClickCapture={(e) => {
            if (e.currentTarget.contains(e.target as Node) && window.matchMedia('(min-width: 64rem)').matches) {
              setCompact(true);
              if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.desktop-sidebar')) document.activeElement.blur();
            }
          }} className="lg:py-2 lg:pr-2">
            <div className={cn('overflow-x-clip bg-canvas lg:rounded-xl lg:border lg:border-line',
              fullBleed
                ? inConversation
                  ? 'h-[100dvh] overflow-hidden lg:h-[calc(100svh-16px)]'
                  : 'h-[calc(100dvh-56px-64px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-hidden lg:h-[calc(100svh-16px)]'
                : 'min-h-[calc(100svh-56px)] pb-tabbar lg:min-h-[calc(100svh-16px)] lg:pb-0')}>
              <div ref={pageContent} className={fullBleed ? 'h-full' : 'mx-auto max-w-[1180px] px-4 py-6 md:px-8 md:py-8'}>
                {children}
              </div>
            </div>
          </main>
          {pathname === '/' && <AssistantLauncher />}
        </div>
        <NewDeliveryDialog key={delivery.task?.id ?? 'standalone'} task={delivery.task} open={delivery.open} projectId={delivery.projectId} onOpenChange={(open) => setDelivery((d) => ({ ...d, open }))} />
        <CreateTaskDialog open={task.open} projectId={task.projectId} status={task.status} onOpenChange={(open) => setTask((t) => ({ ...t, open }))} />
        <NewMessageDialog key={message.mode} open={message.open} mode={message.mode} onOpenChange={(open) => setMessage((m) => ({ ...m, open }))} />
        <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
        <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
        <UploadTray />
        {!inConversation && (
          <>
            <MobileTabBar chatUnread={unreadChat.data?.count} inboxUnread={inboxCount} myOpen={myOpen.data} onCreate={() => setCreateOpen(true)} />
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

function NavLink({ href, label, icon: Icon, active, count, accent }: { href: string; label: string; icon: typeof Newspaper; active: boolean; count?: number; accent?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2.5 rounded-lg px-2 py-1.5 font-medium transition-colors max-lg:py-2.5',
        active ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300' : 'text-ink-2 hover:bg-hover hover:text-ink',
      )}
    >
      <Icon className={cn('h-4 w-4', active ? 'text-teal-600 dark:text-teal-300' : 'text-muted')} />
      <span className="flex-1">{label}</span>
      {!!count && (
        <span className={cn('min-w-5 rounded-full px-1.5 text-center text-[.75rem] font-semibold tabular-nums', accent ? 'bg-orange-500 text-white' : 'bg-surface text-muted')}>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
