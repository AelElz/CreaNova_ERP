'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  BookOpen, CalendarDays, ChevronDown, ChevronsUpDown, CircleUserRound, Clapperboard, FolderKanban, HardDrive, Inbox, LayoutDashboard, ListChecks, ListPlus,
  LogOut, MessageSquarePlus, MessagesSquare, Moon, Plus, Search, Settings, Sun, SunMedium, Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { clearRecent } from '@/lib/recent';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';
import { Avatar } from './ui/misc';
import { Disclosure } from './ui/disclosure';
import { Menu, MenuItem, MenuSeparator } from './ui/menu';

type Item = { href: string; label: string; icon: typeof Inbox; count?: number; quiet?: boolean; also?: string };

/**
 * The five places of every working day, always in the same spot. Everything used less often waits
 * under "More", and account things sit behind your name.
 */
export function Sidebar({ user, counts, onSearch, create }: {
  user: User;
  counts: { tasks?: number; chat?: number; inbox?: number };
  onSearch: () => void;
  create: { delivery: () => void; task: () => void; message: () => void };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const { setPref } = useTheme();
  const isActive = (i: Item) => (i.href === '/' ? pathname === '/' : [i.href, i.also].some((h) => h && (pathname === h || pathname.startsWith(`${h}/`))));
  const main: Item[] = [
    { href: '/', label: tr('Today'), icon: SunMedium },
    { href: '/tasks', label: tr('Tasks'), icon: ListChecks, count: counts.tasks, quiet: true },
    { href: '/projects', label: tr('Projects'), icon: FolderKanban, also: '/deliveries' },
    { href: '/chat', label: tr('Chat'), icon: MessagesSquare, count: counts.chat },
    { href: '/inbox', label: tr('Inbox'), icon: Inbox, count: counts.inbox },
  ];
  const more: Item[] = [
    { href: '/calendar', label: tr('Calendar'), icon: CalendarDays },
    { href: '/library', label: tr('Files'), icon: HardDrive },
    { href: '/team', label: tr('Team'), icon: Users, also: '/u' },
    ...(user.role === 'ADMIN' ? [{ href: '/admin', label: tr('Manage studio'), icon: LayoutDashboard }] : []),
  ];
  const inMore = more.some(isActive);
  const [open, setOpen] = useState(inMore);
  useEffect(() => { if (inMore) setOpen(true); else { try { setOpen(localStorage.getItem('cnh-nav-more') === '1'); } catch {} } }, [inMore]);
  const toggleMore = () => { setOpen(!open); try { localStorage.setItem('cnh-nav-more', open ? '0' : '1'); } catch {} };

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    clearRecent();
    router.replace('/login');
  }

  return (
    <aside className="flex h-full w-[240px] flex-col overflow-y-auto bg-frame px-3 pb-3 pt-4 text-sm">
      <Link href="/" className="mb-5 flex items-center gap-2.5 px-2 font-semibold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-500"><img src="/logo-white.svg" alt="" className="h-[18px] w-[18px]" /></span>
        <span className="truncate text-base tracking-tight">CreaNova Hub</span>
      </Link>

      <Menu align="start" className="min-w-[var(--radix-dropdown-menu-trigger-width)]" trigger={
        <button className="mb-2 flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-600 text-base font-medium text-white shadow-sm transition-[transform,background-color] duration-100 hover:bg-teal-500 active:scale-[0.98] dark:bg-teal-500 dark:hover:bg-teal-400">
          <Plus className="h-4 w-4" /> {tr('New')}
        </button>
      }>
        <MenuItem icon={<Clapperboard />} onSelect={create.delivery}>{tr('Delivery')}<Key k="D" /></MenuItem>
        <MenuItem icon={<ListPlus />} onSelect={create.task}>{tr('Task')}<Key k="C" /></MenuItem>
        <MenuItem icon={<MessageSquarePlus />} onSelect={create.message}>{tr('Message')}<Key k="M" /></MenuItem>
      </Menu>
      <button onClick={onSearch} className="mb-5 flex h-10 w-full shrink-0 items-center gap-2.5 rounded-lg border border-line bg-card px-3 text-muted transition-colors hover:border-faint/60 hover:text-ink">
        <Search className="h-4 w-4" /><span className="flex-1 text-left">{tr('Search')}</span><kbd className="kbd">⌘K</kbd>
      </button>

      <NavList items={main} isActive={isActive} label={tr('Main')} />

      <button onClick={toggleMore} aria-expanded={open} className="mt-3 flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 font-medium text-muted transition-colors hover:text-ink">
        <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', !open && '-rotate-90')} />{tr('More')}
      </button>
      <Disclosure open={open}><NavList items={more} isActive={isActive} label={tr('More')} /></Disclosure>

      <div className="mt-auto pt-4">
        <Menu align="start" className="min-w-[var(--radix-dropdown-menu-trigger-width)]" trigger={
          <button className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-hover">
            <Avatar user={user} size={28} className="ring-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-faint" />
          </button>
        }>
          <MenuItem icon={<CircleUserRound />} onSelect={() => router.push(`/u/${user.username}`)}>{tr('My profile')}</MenuItem>
          <MenuItem icon={<Settings />} onSelect={() => router.push('/settings')}>{tr('Settings')}</MenuItem>
          <MenuItem icon={<BookOpen />} onSelect={() => router.push('/help')}>{tr('Help')}</MenuItem>
          <MenuItem icon={<><Moon className="dark:hidden" /><Sun className="hidden dark:block" /></>} onSelect={() => setPref(document.documentElement.classList.contains('dark') ? 'light' : 'dark')}>
            <span className="dark:hidden">{tr('Dark mode')}</span><span className="hidden dark:inline">{tr('Light mode')}</span>
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<LogOut />} onSelect={logout} danger>{tr('Sign out')}</MenuItem>
        </Menu>
      </div>
    </aside>
  );
}

const Key = ({ k }: { k: string }) => <span className="ml-auto pl-6 max-lg:hidden"><kbd className="kbd">{k}</kbd></span>;

/** Links with one highlight that slides to the page you open. */
function NavList({ items, isActive, label }: { items: Item[]; isActive: (i: Item) => boolean; label: string }) {
  const nav = useRef<HTMLElement>(null);
  const [y, setY] = useState<number | null>(null);
  const [h, setH] = useState(0);
  const active = items.find(isActive)?.href;
  useLayoutEffect(() => {
    const on = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setY(on ? on.offsetTop : null);
    if (on) setH(on.offsetHeight);
  }, [active, items.length]);
  return (
    <nav ref={nav} aria-label={label} className="relative space-y-0.5">
      {y !== null && <span aria-hidden className="absolute inset-x-0 top-0 rounded-lg bg-teal-500/12 transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)]" style={{ height: h, transform: `translateY(${y}px)` }} />}
      {items.map((i) => {
        const on = i.href === active;
        return (
          <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}
            className={cn('relative flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-base font-medium transition-colors max-lg:h-12', on ? 'text-teal-700 dark:text-teal-300' : 'text-ink-2 hover:bg-hover hover:text-ink')}>
            <i.icon className={cn('h-[18px] w-[18px]', on ? '' : 'text-muted')} />
            <span className="flex-1 truncate">{i.label}</span>
            {!!i.count && (
              <span className={cn('min-w-5 rounded-full px-1.5 text-center text-xs font-semibold leading-5 tabular-nums', i.quiet ? 'text-muted' : 'bg-teal-600 text-white dark:bg-teal-500')}>
                {i.count > 99 ? '99+' : i.count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
