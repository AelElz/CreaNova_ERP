'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as D from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { Clapperboard, CornerDownLeft, FolderKanban, HardDrive, LayoutDashboard, Newspaper, Search, Settings, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import type { SearchResults } from '@/lib/types';
import { brandLabel, timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Avatar } from './ui/misc';
import { kindIcon } from './asset-tile';

type Row = { key: string; group: string; label: string; hint?: string; href: string; icon: React.ReactNode };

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
    if (term.length < 2) {
      const pages: Row[] = [
        { key: 'p-feed', group: 'Go to', label: 'Feed', href: '/', icon: <Newspaper /> },
        { key: 'p-projects', group: 'Go to', label: 'Projects', href: '/projects', icon: <FolderKanban /> },
        { key: 'p-library', group: 'Go to', label: 'My library', href: '/library', icon: <HardDrive /> },
        { key: 'p-portfolio', group: 'Go to', label: 'My portfolio', href: `/u/${me.username}`, icon: <UserRound /> },
        { key: 'p-settings', group: 'Go to', label: 'Settings', href: '/settings', icon: <Settings /> },
      ];
      if (me.role === 'ADMIN') pages.push({ key: 'p-admin', group: 'Go to', label: 'Studio dashboard', href: '/admin', icon: <LayoutDashboard /> });
      return pages;
    }
    const d = res.data;
    if (!d) return [];
    return [
      ...d.projects.map((p) => ({ key: `pr-${p.id}`, group: 'Projects', label: p.name, hint: `${brandLabel(p.brand)}${p.client ? ` · ${p.client}` : ''}`, href: `/projects/${p.slug}`, icon: <FolderKanban /> })),
      ...d.deliveries.map((s) => ({ key: `de-${s.id}`, group: 'Deliveries', label: `${s.title}${s.version > 1 ? ` v${s.version}` : ''}`, hint: `${s.author.name} · ${s.project.name} · ${timeAgo(s.createdAt)}`, href: `/deliveries/${s.id}`, icon: <Clapperboard /> })),
      ...d.members.map((u) => ({ key: `me-${u.id}`, group: 'People', label: u.name, hint: u.jobTitle ?? `@${u.username}`, href: `/u/${u.username}`, icon: <Avatar user={u} size={22} /> })),
      ...d.files.map((f) => {
        const I = kindIcon[f.kind];
        return { key: `fi-${f.id}`, group: 'Files', label: f.name, hint: f.owner.name, href: f.submissionId ? `/deliveries/${f.submissionId}` : `/library${f.folderId ? `?folder=${f.folderId}` : ''}`, icon: <I /> };
      }),
    ];
  }, [term, res.data, me]);

  useEffect(() => setActive(0), [rows.length, term]);

  const go = (r?: Row) => {
    if (!r) return;
    onOpenChange(false);
    router.push(r.href);
  };

  let lastGroup = '';
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-32px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-3xl border border-line/70 bg-card shadow-float animate-fade-up focus:outline-none">
          <D.Title className="sr-only">Search</D.Title>
          <D.Description className="sr-only">Search projects, deliveries, people and files</D.Description>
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
              placeholder="Search projects, deliveries, people, files…"
              className="h-14 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint"
            />
            <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted">esc</kbd>
          </div>
          <div className="max-h-[56vh] overflow-y-auto p-2">
            {term.length >= 2 && res.isFetching && !rows.length && <p className="px-3 py-8 text-center text-sm text-muted">Searching…</p>}
            {term.length >= 2 && !res.isFetching && !rows.length && <p className="px-3 py-8 text-center text-sm text-muted">Nothing found for “{term}”</p>}
            {rows.map((r, i) => {
              const header = r.group !== lastGroup;
              lastGroup = r.group;
              return (
                <div key={r.key}>
                  {header && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-faint">{r.group}</p>}
                  <button
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', i === active ? 'bg-teal-50' : '')}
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
