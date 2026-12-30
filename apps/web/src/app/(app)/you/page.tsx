'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarDays, ChevronRight, FolderKanban, HardDrive, LayoutDashboard, ListChecks, LogOut, Moon, Settings, Sun, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '@/lib/api';
import { bytes } from '@/lib/format';
import { locale, plural, tr } from '@/lib/i18n';
import { useLogout } from '@/lib/logout';
import { useMe } from '@/lib/session';
import { useSocketCtx } from '@/lib/socket';
import { useTheme } from '@/lib/theme';
import type { MemberStats, Project, Task } from '@/lib/types';
import { cn } from '@/lib/utils';
import { StorageBar } from '@/components/storage-bar';
import { NewDot } from '@/components/ui/new-dot';
import { useUnread } from '@/components/notifications';
import { Avatar, Badge } from '@/components/ui/misc';

type Place = { href: string; label: string; icon: LucideIcon; hint?: string; news?: boolean };

/** The last tab on a phone: who you are, how you are doing, and every place that has no tab of its own. */
export default function YouPage() {
  const me = useMe();
  const isAdmin = me.role === 'ADMIN';
  const logout = useLogout();
  const { setPref } = useTheme();
  const { online, onlineKnown } = useSocketCtx();
  const stats = useQuery({ queryKey: ['stats', 'member', me.id], queryFn: () => api<MemberStats>(`/stats/member/${me.id}`) }).data;
  const tasks = useQuery({ queryKey: ['tasks', 'list', 'assignee=me&open=1'], queryFn: () => api<Task[]>('/tasks?assignee=me&open=1'), select: (t) => t.length }).data;
  const projects = useQuery({ queryKey: ['projects', ''], queryFn: () => api<Project[]>('/projects?'), select: (p) => p.length }).data;
  const signups = useQuery({ queryKey: ['access', 'count'], queryFn: () => api<{ count: number }>('/access/pending-count'), enabled: isAdmin }).data?.count;

  const news = useUnread();

  const places: Place[] = [
    { href: '/tasks', label: tr('Tasks'), icon: ListChecks, news: news.tasks > 0, hint: tasks === undefined ? undefined : tasks ? plural(tasks, '{n} open task', '{n} open tasks') : tr('All done') },
    { href: '/projects', label: tr('Projects'), icon: FolderKanban, news: news.projects > 0, hint: projects === undefined ? undefined : plural(projects, '{n} open project', '{n} open projects') },
    { href: '/calendar', label: tr('Calendar'), icon: CalendarDays, hint: new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric' }) },
    { href: '/library', label: tr('Files'), icon: HardDrive, hint: stats && tr('{size} stored', { size: bytes(stats.bytes_total) }) },
    { href: '/team', label: tr('Team'), icon: Users, hint: onlineKnown ? tr('{n} online now', { n: online.size }) : undefined },
    ...(isAdmin ? [{ href: '/admin', label: tr('Manage studio'), icon: LayoutDashboard, news: !!signups, hint: signups ? plural(signups, '{n} sign-up waiting', '{n} sign-ups waiting') : tr('People and activity') }] : []),
  ];
  const chip = 'inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 text-sm font-medium transition-colors hover:bg-hover [&>svg]:h-[18px] [&>svg]:w-[18px]';

  return (
    <div className="mx-auto max-w-[560px]">
      <title>{`${tr('You')} · CreaNova Hub`}</title>
      <Link href={`/u/${me.username}`} prefetch className="flex items-center gap-4">
        <span className="you-ring grid shrink-0 rounded-full p-[3px]"><Avatar user={me} size={76} className="ring-[3px] ring-canvas" /></span>
        <span className="min-w-0 flex-1">
          <span className="headline flex items-center gap-2 text-[24px]"><span className="truncate">{me.name}</span>{isAdmin && <Badge tone="teal">{tr('Admin')}</Badge>}</span>
          <span className="mt-1 block truncate text-sm text-muted">@{me.username}{me.jobTitle && ` · ${me.jobTitle}`}</span>
          <span className="mt-1 flex items-center text-sm font-medium text-teal-700">{tr('View profile')}<ChevronRight className="h-4 w-4" /></span>
        </span>
      </Link>

      <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 no-bar">
        <Link href="/settings" prefetch className={chip}><Settings />{tr('Settings')}</Link>
        <button type="button" onClick={() => setPref(document.documentElement.classList.contains('dark') ? 'light' : 'dark')} className={chip}>
          <Moon className="dark:hidden" /><Sun className="hidden dark:block" /><span className="dark:hidden">{tr('Dark mode')}</span><span className="hidden dark:inline">{tr('Light mode')}</span>
        </button>
        <Link href="/help" prefetch className={chip}><BookOpen />{tr('Help')}</Link>
      </div>

      <dl className="mt-6 grid grid-cols-3 divide-x divide-line/70 rounded-2xl border border-line bg-card py-3.5 text-center">
        {([[tr('Deliveries'), stats?.total], [tr('This week'), stats?.week], [tr('Videos'), stats?.videos_total]] as const).map(([label, n]) => (
          <div key={label} className="flex min-w-0 flex-col px-2">
            <dt className="mt-0.5 truncate text-xs text-muted">{label}</dt>
            <dd className="order-first text-xl font-semibold tabular-nums">{n ?? '–'}</dd>
          </div>
        ))}
      </dl>

      <nav aria-label={tr('More')} className="mt-4 grid grid-cols-2 gap-3">
        {places.map((p, i) => {
          const wide = places.length % 2 === 1 && i === 0; // an odd number: the first one takes the whole row
          return (
          <Link key={p.href} href={p.href} prefetch
            className={cn('relative flex rounded-2xl border border-line bg-card p-4 transition-[transform,background-color] duration-100 hover:bg-hover active:scale-[0.97]', wide ? 'col-span-2 items-center gap-4' : 'min-h-[112px] flex-col justify-between')}>
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-300"><p.icon className="h-[22px] w-[22px]" strokeWidth={1.9} /></span>
            <NewDot show={p.news} className={cn('absolute right-4', wide ? 'top-1/2 -translate-y-1/2' : 'top-4')} />
            <span className={cn('min-w-0', !wide && 'mt-3')}>
              <span className="block truncate text-base font-semibold">{p.label}</span>
              <span className="block min-h-[1.25rem] truncate text-sm text-muted first-letter:uppercase">{p.hint}</span>
            </span>
          </Link>
          );
        })}
      </nav>

      {isAdmin && <StorageBar className="mt-3" />}

      <button type="button" onClick={logout} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-medium text-red-600 transition-colors hover:bg-hover dark:text-red-400">
        <LogOut className="h-[18px] w-[18px]" />{tr('Sign out')}
      </button>
    </div>
  );
}
