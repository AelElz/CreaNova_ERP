'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity, BookOpen, CalendarDays, ChevronDown, CircleUserRound, FolderKanban, HardDrive, Inbox, Keyboard, LayoutDashboard, ListChecks, LogOut, Menu as MenuIcon,
  MessagesSquare, Monitor, Moon, Newspaper, PenSquare, Search, Settings, Sun, Users, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { SessionContext } from '@/lib/session';
import { useTheme, type ThemePref } from '@/lib/theme';
import { UploadProvider } from '@/lib/uploads';
import { SocketProvider } from '@/lib/socket';
import { useLiveEvents } from '@/lib/live';
import { useGlobalShortcuts } from '@/lib/shortcuts';
import { cn } from '@/lib/utils';
import { Avatar, Spinner } from './ui/misc';
import { Menu, MenuItem, MenuSeparator } from './ui/menu';
import { DeliveryContext } from './delivery-context';
import { NewDeliveryDialog } from './new-delivery-dialog';
import { CommandPalette } from './command-palette';
import { UploadTray } from './upload-tray';
import { PasswordGate } from './password-gate';
import { ShortcutsDialog } from './shortcuts-dialog';
import { CreateTaskDialog } from './tasks/create-task-dialog';
import { NewMessageDialog } from './chat/new-message-dialog';
import { ShellContext } from './shell-context';
import { CreateSheet, InstallBanner, MobileTabBar } from './mobile-nav';

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('/auth/me'), retry: false });

  // Not signed in (or session expired) → go to the login page instead of spinning forever.
  useEffect(() => {
    if (me.isError) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [me.isError, pathname, router]);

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
        <UploadProvider>
          <Shell user={me.data}>{children}</Shell>
        </UploadProvider>
      </SocketProvider>
    </SessionContext.Provider>
  );
}

function Shell({ user, children }: { user: User; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { pref, setPref } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [task, setTask] = useState<{ open: boolean; projectId?: string; status?: any }>({ open: false });
  const [message, setMessage] = useState<{ open: boolean; mode?: 'dm' | 'channel' }>({ open: false });
  const [delivery, setDelivery] = useState<{ open: boolean; projectId?: string }>({ open: false });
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
  const fullBleed = pathname.startsWith('/chat');
  // inside a conversation on a phone: full screen, no app header / tab bar (the conversation has its own)
  const inConversation = /^\/chat\/[^/]+/.test(pathname);
  const titles: Record<string, string> = { '/': 'Feed', '/chat': 'Chat', '/tasks': 'My work', '/inbox': 'Inbox', '/projects': 'Projects', '/calendar': 'Calendar', '/library': 'My library', '/team': 'Team', '/help': 'Help', '/settings': 'Settings', '/admin': 'Dashboard', '/deliveries': 'Review', '/u': 'Profile' };
  const mobileTitle = titles[pathname] ?? titles['/' + pathname.split('/')[1]] ?? 'CreaNova Hub';

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }

  const themes: { key: ThemePref; label: string; icon: ReactNode }[] = [
    { key: 'light', label: 'Light', icon: <Sun /> },
    { key: 'dark', label: 'Dark', icon: <Moon /> },
    { key: 'system', label: 'Match my device', icon: <Monitor /> },
  ];

  const sidebar = (
    <aside className="flex h-full w-[240px] flex-col bg-frame px-2.5 pb-3 pt-3 text-[13px]">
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
            <p className="text-[13px] font-semibold">{user.name}</p>
            <p className="text-[12px] text-muted">{user.email}</p>
          </div>
          <MenuSeparator />
          <MenuItem icon={<CircleUserRound />} onSelect={() => router.push(`/u/${user.username}`)}>My portfolio</MenuItem>
          <MenuItem icon={<Settings />} onSelect={() => router.push('/settings')}>Settings</MenuItem>
          <MenuItem icon={<Keyboard />} onSelect={() => setHelpOpen(true)}>Keyboard shortcuts</MenuItem>
          <MenuSeparator />
          <div className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">Appearance</div>
          {themes.map((t) => (
            <MenuItem key={t.key} icon={t.icon} onSelect={() => setPref(t.key)}>
              <span className="flex-1">{t.label}</span>
              {pref === t.key && <span className="h-2 w-2 rounded-full bg-teal-500" />}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem icon={<LogOut />} onSelect={logout} danger>Sign out</MenuItem>
        </Menu>
        <button onClick={() => setSearchOpen(true)} className="rounded-lg p-2 text-muted hover:bg-hover hover:text-ink" aria-label="Search (⌘K)" title="Search  ⌘K"><Search className="h-4 w-4" /></button>
        <button onClick={() => setDelivery({ open: true })} className="rounded-lg bg-orange-500 p-2 text-white shadow-sm hover:bg-orange-600" aria-label="New delivery (D)" title="New delivery  D"><PenSquare className="h-4 w-4" /></button>
      </div>

      <nav className="space-y-px">
        <NavLink href="/inbox" label="Inbox" icon={Inbox} active={isActive('/inbox')} count={unreadInbox.data?.count} accent />
        <NavLink href="/tasks" label="My work" icon={ListChecks} active={isActive('/tasks')} count={myOpen.data} />
        <NavLink href="/" label="Feed" icon={Newspaper} active={isActive('/')} />
        <NavLink href="/chat" label="Chat" icon={MessagesSquare} active={isActive('/chat')} count={unreadChat.data?.count} accent />
      </nav>

      <p className="mb-1 mt-5 px-2 text-[11px] font-medium text-faint">Workspace</p>
      <nav className="space-y-px">
        <NavLink href="/projects" label="Projects" icon={FolderKanban} active={isActive('/projects')} />
        <NavLink href="/calendar" label="Calendar" icon={CalendarDays} active={isActive('/calendar')} />
        <NavLink href="/library" label="My library" icon={HardDrive} active={isActive('/library')} />
        <NavLink href="/team" label="Team" icon={Users} active={isActive('/team') || pathname.startsWith('/u/')} />
      </nav>

      {isAdmin && (
        <>
          <p className="mb-1 mt-5 px-2 text-[11px] font-medium text-faint">Admin</p>
          <nav className="space-y-px">
            <NavLink href="/admin" label="Dashboard" icon={LayoutDashboard} active={pathname === '/admin'} />
            <NavLink href="/admin/members" label="Members" icon={Users} active={isActive('/admin/members')} />
            <NavLink href="/admin/activity" label="Activity log" icon={Activity} active={isActive('/admin/activity')} />
          </nav>
        </>
      )}

      <div className="mt-auto space-y-px">
        <NavLink href="/help" label="Help & docs" icon={BookOpen} active={isActive('/help')} />
        <Link href={`/u/${user.username}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover">
          <Avatar user={user} size={22} />
          <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
          <span className="eyebrow text-[11px] text-faint">{isAdmin ? 'admin' : 'member'}</span>
        </Link>
      </div>
    </aside>
  );

  return (
    <ShellContext.Provider value={{ createTask: (projectId, status) => setTask({ open: true, projectId, status }), newMessage: (mode = 'dm') => setMessage({ open: true, mode }) }}>
      <DeliveryContext.Provider value={{ openDelivery: (projectId) => setDelivery({ open: true, projectId }) }}>
        <div className="min-h-svh bg-frame">
          <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">{sidebar}</div>

          {/* Mobile top bar */}
          {!inConversation && (
            <header className={cn('glass safe-top sticky top-0 z-20 border-b transition-[border-color,box-shadow] duration-200 lg:hidden', scrolled ? 'border-line/50 shadow-[0_10px_24px_-18px_rgb(0_0_0/0.45)]' : 'border-transparent')}>
              <div className="flex h-14 items-center gap-1 px-2">
                <button onClick={() => setMobileOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label="Open menu"><MenuIcon className="h-5 w-5" /></button>
                <span className="flex flex-1 items-center gap-2 truncate text-[17px] font-semibold tracking-tight">{mobileTitle}</span>
                <button onClick={() => setSearchOpen(true)} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl hover:bg-hover" aria-label="Search"><Search className="h-5 w-5" /></button>
                <Link href={`/u/${user.username}`} className="touch-press flex h-11 w-11 items-center justify-center rounded-xl" aria-label="My profile"><Avatar user={user} size={30} /></Link>
              </div>
            </header>
          )}
          {mobileOpen && (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
              <div className="absolute inset-y-0 left-0 animate-fade-up shadow-float">{sidebar}</div>
              <button onClick={() => setMobileOpen(false)} className="absolute left-[252px] top-3 rounded-lg bg-card p-2.5 shadow" aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
          )}

          <main className="lg:py-2 lg:pl-[240px] lg:pr-2">
            <div className={cn('bg-canvas lg:rounded-xl lg:border lg:border-line',
              fullBleed
                ? inConversation
                  ? 'h-[100dvh] overflow-hidden lg:h-[calc(100svh-16px)]'
                  : 'h-[calc(100dvh-56px-64px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-hidden lg:h-[calc(100svh-16px)]'
                : 'min-h-[calc(100svh-56px)] pb-tabbar lg:min-h-[calc(100svh-16px)] lg:pb-0')}>
              {fullBleed ? children : <div className="mx-auto max-w-[1180px] px-4 py-6 md:px-8 md:py-8">{children}</div>}
            </div>
          </main>
        </div>
        <NewDeliveryDialog open={delivery.open} projectId={delivery.projectId} onOpenChange={(open) => setDelivery((d) => ({ ...d, open }))} />
        <CreateTaskDialog open={task.open} projectId={task.projectId} status={task.status} onOpenChange={(open) => setTask((t) => ({ ...t, open }))} />
        <NewMessageDialog key={message.mode} open={message.open} mode={message.mode} onOpenChange={(open) => setMessage((m) => ({ ...m, open }))} />
        <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
        <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
        <UploadTray />
        {!inConversation && (
          <>
            <MobileTabBar chatUnread={unreadChat.data?.count} inboxUnread={unreadInbox.data?.count} myOpen={myOpen.data} onCreate={() => setCreateOpen(true)} />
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
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2.5 rounded-lg px-2 py-1.5 font-medium transition-colors max-lg:py-2.5',
        active ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300' : 'text-ink-2 hover:bg-hover hover:text-ink',
      )}
    >
      <Icon className={cn('h-4 w-4', active ? 'text-teal-600 dark:text-teal-300' : 'text-muted')} />
      <span className="flex-1">{label}</span>
      {!!count && (
        <span className={cn('min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold tabular-nums', accent ? 'bg-orange-500 text-white' : 'bg-surface text-muted')}>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
