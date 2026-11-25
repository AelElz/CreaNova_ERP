'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity, FolderKanban, HardDrive, LayoutDashboard, LogOut, Menu as MenuIcon, Monitor, Moon, Newspaper, Plus, Search, Settings, Sun, UserRound, Users, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { SessionContext } from '@/lib/session';
import { useTheme, type ThemePref } from '@/lib/theme';
import { UploadProvider } from '@/lib/uploads';
import { useLiveEvents } from '@/lib/live';
import { cn } from '@/lib/utils';
import { Avatar, Spinner } from './ui/misc';
import { Menu, MenuItem, MenuSeparator } from './ui/menu';
import { DeliveryContext } from './delivery-context';
import { NewDeliveryDialog } from './new-delivery-dialog';
import { NotificationBell } from './notification-bell';
import { CommandPalette } from './command-palette';
import { UploadTray } from './upload-tray';
import { PasswordGate } from './password-gate';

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
      <div className="flex min-h-svh items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (me.data.mustChangePassword) return <PasswordGate user={me.data} />;

  return (
    <SessionContext.Provider value={me.data}>
      <UploadProvider>
        <Shell user={me.data}>{children}</Shell>
      </UploadProvider>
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
  const [delivery, setDelivery] = useState<{ open: boolean; projectId?: string }>({ open: false });
  const isAdmin = user.role === 'ADMIN';
  useLiveEvents(true);

  useEffect(() => setMobileOpen(false), [pathname]);

  const nav = [
    { href: '/', label: 'Feed', icon: Newspaper },
    { href: '/projects', label: 'Projects', icon: FolderKanban },
    { href: '/library', label: 'My library', icon: HardDrive },
    { href: `/u/${user.username}`, label: 'My portfolio', icon: UserRound },
    { href: '/team', label: 'Team', icon: Users },
  ];
  const adminNav = [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/admin/members', label: 'Members', icon: Users },
    { href: '/admin/activity', label: 'Activity log', icon: Activity },
  ];
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }

  const themes: { key: ThemePref; label: string; icon: ReactNode }[] = [
    { key: 'light', label: 'Light', icon: <Sun /> },
    { key: 'dark', label: 'Dark', icon: <Moon /> },
    { key: 'system', label: 'Match my Mac', icon: <Monitor /> },
  ];

  const sidebar = (
    <aside className="brand-sidebar flex h-full w-[264px] flex-col px-4 py-5 text-white">
      <div className="mb-6 flex items-center gap-1 pl-2">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5">
          <img src="/logo-white.svg" alt="" className="h-8 w-8" />
          <div className="min-w-0 leading-tight">
            <div className="text-[15px] font-semibold tracking-tight">CreaNova Hub</div>
            <div className="eyebrow truncate text-[12px] text-white/75">CreaNova & Roll Studio</div>
          </div>
        </Link>
        <NotificationBell />
      </div>

      <button
        onClick={() => setSearchOpen(true)}
        className="mb-3 flex h-10 items-center gap-2.5 rounded-xl bg-white/10 px-3 text-sm text-white/80 ring-1 ring-white/10 transition hover:bg-white/15"
      >
        <Search className="h-4 w-4" /> <span className="flex-1 text-left">Search</span>
        <kbd className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] font-medium">⌘K</kbd>
      </button>

      <button
        onClick={() => setDelivery({ open: true })}
        className="mb-6 flex h-11 items-center justify-center gap-2 rounded-full bg-orange-500 text-[15px] font-semibold shadow-lg shadow-orange-900/25 transition hover:bg-orange-600 active:scale-[0.98]"
      >
        <Plus className="h-[18px] w-[18px]" strokeWidth={2.5} /> New delivery
      </button>

      <nav className="space-y-0.5">
        {nav.map((n) => (
          <NavLink key={n.href} {...n} active={isActive(n.href)} />
        ))}
      </nav>

      {isAdmin && (
        <>
          <div className="eyebrow mb-1.5 mt-7 px-3 text-[13px] text-white/65">administration</div>
          <nav className="space-y-0.5">
            {adminNav.map((n) => (
              <NavLink key={n.href} {...n} active={n.href === '/admin' ? pathname === '/admin' : isActive(n.href)} />
            ))}
          </nav>
        </>
      )}

      <div className="mt-auto">
        <Menu
          align="start"
          trigger={
            <button className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-white/10">
              <Avatar user={user} size={36} className="ring-white/30" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{user.name}</div>
                <div className="truncate text-xs text-white/70">{user.jobTitle ?? (isAdmin ? 'Admin' : 'Member')}</div>
              </div>
            </button>
          }
        >
          <MenuItem icon={<UserRound />} onSelect={() => router.push(`/u/${user.username}`)}>My portfolio</MenuItem>
          <MenuItem icon={<Settings />} onSelect={() => router.push('/settings')}>Settings</MenuItem>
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
      </div>
    </aside>
  );

  return (
    <DeliveryContext.Provider value={{ openDelivery: (projectId) => setDelivery({ open: true, projectId }) }}>
      <div className="min-h-svh bg-canvas">
        <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">{sidebar}</div>

        {/* Mobile top bar */}
        <header className="glass sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-line/60 px-3 lg:hidden">
          <button onClick={() => setMobileOpen(true)} className="rounded-full p-2 hover:bg-surface" aria-label="Open menu">
            <MenuIcon className="h-5 w-5" />
          </button>
          <span className="flex flex-1 items-center gap-2 font-semibold tracking-tight">
            <img src="/logo.svg" alt="" className="h-6 w-6" /> CreaNova Hub
          </span>
          <button onClick={() => setSearchOpen(true)} className="rounded-full p-2 hover:bg-surface" aria-label="Search"><Search className="h-5 w-5" /></button>
          <NotificationBell variant="bar" />
          <button onClick={() => setDelivery({ open: true })} className="ml-1 rounded-full bg-orange-500 p-2 text-white" aria-label="New delivery">
            <Plus className="h-5 w-5" />
          </button>
        </header>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/30" onClick={() => setMobileOpen(false)} />
            <div className="absolute inset-y-0 left-0 animate-fade-up">{sidebar}</div>
            <button onClick={() => setMobileOpen(false)} className="absolute left-[276px] top-4 rounded-full bg-card p-2 shadow" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        <main className="lg:pl-[264px]">
          <div className="mx-auto max-w-[1180px] px-4 py-8 md:px-8 md:py-10">{children}</div>
        </main>
      </div>
      <NewDeliveryDialog open={delivery.open} projectId={delivery.projectId} onOpenChange={(open) => setDelivery((d) => ({ ...d, open }))} />
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
      <UploadTray />
    </DeliveryContext.Provider>
  );
}

function NavLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Newspaper; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition',
        active ? 'bg-white text-teal-700 shadow-sm dark:bg-white/15 dark:text-white' : 'text-white/90 hover:bg-white/10',
      )}
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 2} />
      {label}
    </Link>
  );
}
