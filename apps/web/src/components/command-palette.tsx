'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as D from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarDays, Clapperboard, CornerDownLeft, FolderKanban, HardDrive, Hash, Inbox, LayoutDashboard, ListChecks, ListPlus, MessageSquarePlus, MessagesSquare, Moon, PenSquare, Search, Settings, SunMedium, UserRound, Users } from 'lucide-react';
import { useShell } from './shell-context';
import { useDelivery } from './delivery-context';
import { useTheme } from '@/lib/theme';
import { api } from '@/lib/api';
import type { SearchResults } from '@/lib/types';
import { brandLabel, timeAgo } from '@/lib/format';
import { readRecent } from '@/lib/recent';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Avatar } from './ui/misc';
import { kindIcon } from './asset-tile';
import { tr } from '@/lib/i18n';

type Row = { key: string; group: string; label: string; hint?: string; href?: string; run?: () => void; icon: React.ReactNode };

function useDebounced<T>(value: T, ms = 200) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** ⌘K / Ctrl+K — jump anywhere: projects, deliveries, people, files and pages. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const me = useMe();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const shell = useShell();
  const { openDelivery } = useDelivery();
  const { pref, setPref } = useTheme();
  const term = useDebounced(q.trim());
  const res = useQuery({ queryKey: ['search', term], queryFn: () => api<SearchResults>(`/search?q=${encodeURIComponent(term)}`), enabled: open && term.length >= 2 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  const rows = useMemo<Row[]>(() => {
    const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    const create: Row[] = [
      { key: 'a-delivery', group: tr('New'), label: tr('New delivery'), hint: 'D', run: () => openDelivery(), icon: <PenSquare /> },
      { key: 'a-task', group: tr('New'), label: tr('New task'), hint: 'C', run: () => shell.createTask(), icon: <ListPlus /> },
      { key: 'a-dm', group: tr('New'), label: tr('New message'), hint: 'M', run: () => shell.newMessage('dm'), icon: <MessageSquarePlus /> },
    ];
    if (term.length < 2) {
      return [
        ...readRecent(me.id).map((r) => ({ key: `re-${r.href}`, group: tr('Recent'), label: r.label, hint: r.hint, href: r.href, icon: r.kind === 'project' ? <FolderKanban /> : r.kind === 'task' ? <ListChecks /> : <Clapperboard /> })),
        ...create,
      ];
    }
    // Pages and settings only appear when their name is typed: the sidebar already shows the main ones.
    const pages: Row[] = [
      { key: 'p-today', group: '', label: tr('Today'), href: '/', icon: <SunMedium /> },
      { key: 'p-tasks', group: '', label: tr('Tasks'), href: '/tasks', icon: <ListChecks /> },
      { key: 'p-projects', group: '', label: tr('Projects'), href: '/projects', icon: <FolderKanban /> },
      { key: 'p-chat', group: '', label: tr('Chat'), href: '/chat', icon: <MessagesSquare /> },
      { key: 'p-inbox', group: '', label: tr('Notifications'), href: '/inbox', icon: <Inbox /> },
      { key: 'p-cal', group: '', label: tr('Calendar'), href: '/calendar', icon: <CalendarDays /> },
      { key: 'p-library', group: '', label: tr('Files'), href: '/library', icon: <HardDrive /> },
      { key: 'p-team', group: '', label: tr('Team'), href: '/team', icon: <Users /> },
      { key: 'p-profile', group: '', label: tr('My profile'), href: `/u/${me.username}`, icon: <UserRound /> },
      { key: 'p-settings', group: '', label: tr('Settings'), href: '/settings', icon: <Settings /> },
      { key: 'p-help', group: '', label: tr('Help'), href: '/help', icon: <BookOpen /> },
      { key: 'a-channel', group: '', label: tr('Create a channel'), run: () => shell.newMessage('channel'), icon: <Hash /> },
      { key: 'a-theme', group: '', label: isDark ? tr('Switch to light mode') : tr('Switch to dark mode'), run: () => setPref(isDark ? 'light' : 'dark'), icon: <Moon /> },
      ...(me.role === 'ADMIN' ? [{ key: 'p-admin', group: '', label: tr('Manage studio'), href: '/admin', icon: <LayoutDashboard /> }] : []),
    ];
    const plain = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const local = [...create, ...pages].filter((r) => plain(r.label).includes(plain(term))).slice(0, 4).map((r) => ({ ...r, group: tr('Go to'), hint: undefined }));
    const d = res.data;
    if (!d) return local;
    return [
      ...local,
      ...d.projects.map((p) => ({ key: `pr-${p.id}`, group: tr('Projects'), label: p.name, hint: `${brandLabel(p.brand)}${p.client ? ` · ${p.client}` : ''}`, href: `/projects/${p.slug}`, icon: <FolderKanban /> })),
      ...d.deliveries.map((s) => ({ key: `de-${s.id}`, group: tr('Deliveries'), label: `${s.title}${s.version > 1 ? ` v${s.version}` : ''}`, hint: `${s.author.name} · ${s.project.name} · ${timeAgo(s.createdAt)}`, href: `/deliveries/${s.id}`, icon: <Clapperboard /> })),
      ...d.members.map((u) => ({ key: `me-${u.id}`, group: tr('People'), label: u.name, hint: u.jobTitle ?? `@${u.username}`, href: `/u/${u.username}`, icon: <Avatar user={u} size={22} /> })),
      ...d.files.map((f) => {
        const I = kindIcon[f.kind];
        return { key: `fi-${f.id}`, group: tr('Files'), label: f.name, hint: f.owner.name, href: f.submissionId ? `/deliveries/${f.submissionId}` : `/library${f.folderId ? `?folder=${f.folderId}` : ''}`, icon: <I /> };
      }),
    ];
  }, [open, term, res.data, me, shell, openDelivery, setPref, pref]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setActive(0), [rows.length, term]);

  const go = (r?: Row) => {
    if (!r) return;
    onOpenChange(false);
    if (r.run) setTimeout(r.run, 20);
    else if (r.href) router.push(r.href);
  };

  let lastGroup = '';
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/35 lg:backdrop-blur-[2px]" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-32px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-3xl border border-line/70 bg-card shadow-float animate-fade-up focus:outline-none">
          <D.Title className="sr-only">{tr('Search')}</D.Title>
          <D.Description className="sr-only">{tr('Search projects, deliveries, people and files')}</D.Description>
          <div className="flex items-center gap-3 border-b border-line/60 px-5">
            <Search className="h-5 w-5 text-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
                if (e.key === 'Enter') { e.preventDefault(); go(rows[active]); }
              }}
              placeholder={tr('Search projects, deliveries, people, files…')}
              className="h-14 flex-1 bg-transparent text-[16px] outline-none focus-visible:outline-none placeholder:text-faint"
            />
            <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[.75rem] text-muted">esc</kbd>
          </div>
          <div className="max-h-[56vh] overflow-y-auto p-2">
            {term.length >= 2 && res.isFetching && !rows.length && <p className="px-3 py-8 text-center text-sm text-muted">{tr('Searching…')}</p>}
            {term.length >= 2 && !res.isFetching && !rows.length && <p className="px-3 py-8 text-center text-sm text-muted">{tr('Nothing found for “{term}”', { term })}</p>}
            {rows.map((r, i) => {
              const header = r.group !== lastGroup;
              lastGroup = r.group;
              return (
                <div key={r.key}>
                  {header && <p className="px-3 pb-1 pt-3 text-xs font-semibold text-muted">{r.group}</p>}
                  <button
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === active ? 'bg-teal-50' : '')}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-teal-600 [&>svg]:h-4 [&>svg]:w-4">{r.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.label}</span>
                      {r.hint && <span className="block truncate text-xs text-muted">{r.hint}</span>}
                    </span>
                    {i === active && <CornerDownLeft className="h-4 w-4 text-faint" />}
                  </button>
                </div>
              );
            })}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
