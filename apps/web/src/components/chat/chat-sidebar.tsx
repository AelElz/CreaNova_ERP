'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Clapperboard, Hash, Lock, Plus, Search, Star } from 'lucide-react';
import { api } from '@/lib/api';
import type { ChannelList, ChannelSummary } from '@/lib/types';
import { useMe } from '@/lib/session';
import { useSocketCtx } from '@/lib/socket';
import { cn } from '@/lib/utils';
import { Avatar, Skeleton, ErrorState } from '../ui/misc';
import { useShell } from '../shell-context';
import { tr } from '@/lib/i18n';

export function channelIcon(c: Pick<ChannelSummary, 'type'>) {
  return c.type === 'PRIVATE' ? Lock : c.type === 'PROJECT' ? Clapperboard : Hash;
}

export function useChannels() {
  return useQuery({ queryKey: ['chat', 'channels'], queryFn: () => api<ChannelList>('/chat/channels'), refetchInterval: 60_000 });
}

export function ChatSidebar({ className }: { className?: string }) {
  const { id } = useParams<{ id?: string }>();
  const me = useMe();
  const { newMessage } = useShell();
  const { online } = useSocketCtx();
  const qc = useQueryClient();
  const list = useChannels();
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState({ starred: true, channels: true, projects: true, dms: true, browse: false });
  const join = useMutation({
    mutationFn: (cid: string) => api(`/chat/channels/${cid}/join`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chat'] }),
  });

  const presence = new Set([...(list.data?.online ?? []), ...online]);
  const all = (list.data?.channels ?? []).filter((c) => (c.type === 'DIRECT' ? dmName(c, me.id) : c.name).toLowerCase().includes(filter.toLowerCase()));
  const starred = all.filter((c) => c.starred);
  const rest = all.filter((c) => !c.starred);
  const sections = [
    { key: 'starred' as const, title: tr('Starred'), items: starred },
    { key: 'channels' as const, title: tr('Channels'), items: rest.filter((c) => c.type === 'PUBLIC' || c.type === 'PRIVATE'), add: () => newMessage('channel') },
    { key: 'projects' as const, title: tr('Project chats'), items: rest.filter((c) => c.type === 'PROJECT') },
    { key: 'dms' as const, title: tr('Direct messages'), items: rest.filter((c) => c.type === 'DIRECT'), add: () => newMessage('dm') },
  ];

  return (
    <aside className={cn('flex h-full w-full flex-col border-r border-line bg-canvas md:w-[260px]', className)}>
      <div className="flex h-12 items-center justify-between border-b border-line px-3 max-md:hidden">
        <h1 className="headline text-[15px]">{tr('Chat')}</h1>
        <button onClick={() => newMessage('dm')} className="rounded-lg p-2 text-muted hover:bg-hover hover:text-ink" aria-label={tr('New message (M)')} title={tr('New message  M')}><Plus className="h-4 w-4" /></button>
      </div>
      <div className="p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={tr('Find a conversation')} aria-label={tr('Find a conversation')}
            className="h-8 w-full rounded-lg border border-line bg-surface pl-8 pr-2 text-[13px] outline-none placeholder:text-faint focus:border-teal-500 max-md:h-10" />
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 pb-4">
        {list.isLoading && <div className="space-y-2 p-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-6" />)}</div>}
        {list.isError && !list.data && <ErrorState inline what={'channels'} error={list.error} retry={() => list.refetch()} className="m-2" />}
        {sections.map((s) => (s.items.length || s.add) && (s.key !== 'starred' || s.items.length) ? (
          <div key={s.key} className="mt-2">
            <div className="group flex items-center gap-1 px-1.5 py-1">
              <button onClick={() => setOpen((o) => ({ ...o, [s.key]: !o[s.key] }))} className="flex flex-1 items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-faint hover:text-muted">
                <ChevronDown className={cn('h-3 w-3 transition-transform', !open[s.key] && '-rotate-90')} />{s.title}
              </button>
              {s.add && <button onClick={s.add} className="rounded p-1 text-faint opacity-0 hover:bg-hover hover:text-ink group-hover:opacity-100 max-md:opacity-100" aria-label={tr('Add to {title}', { title: s.title })}><Plus className="h-3.5 w-3.5" /></button>}
            </div>
            {open[s.key] && s.items.map((c) => <Row key={c.id} c={c} active={c.id === id} meId={me.id} online={presence} />)}
          </div>
        ) : null)}
        {!!list.data?.browse.length && (
          <div className="mt-3">
            <button onClick={() => setOpen((o) => ({ ...o, browse: !o.browse }))} className="flex w-full items-center gap-1 px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-faint hover:text-muted">
              <ChevronDown className={cn('h-3 w-3 transition-transform', !open.browse && '-rotate-90')} />Browse channels · {list.data.browse.length}
            </button>
            {open.browse && list.data.browse.map((b) => (
              <div key={b.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-muted">
                <Hash className="h-3.5 w-3.5" /><span className="flex-1 truncate">{b.name}</span>
                <button onClick={() => join.mutate(b.id)} className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-medium text-ink hover:bg-hover">{tr('Join')}</button>
              </div>
            ))}
          </div>
        )}
      </nav>
    </aside>
  );
}

export function dmName(c: Pick<ChannelSummary, 'members' | 'name'>, meId: string) {
  const others = (c.members ?? []).filter((m) => m.id !== meId);
  return others.length ? others.map((m) => m.name).join(', ') : c.name;
}

function Row({ c, active, meId, online }: { c: ChannelSummary; active: boolean; meId: string; online: Set<string> }) {
  const Icon = channelIcon(c);
  const isDm = c.type === 'DIRECT';
  const others = (c.members ?? []).filter((m) => m.id !== meId);
  const unread = c.unread > 0 && !c.muted;
  return (
    <Link href={`/chat/${c.id}`} aria-current={active ? 'page' : undefined}
      className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] transition-colors max-md:py-2.5',
        active ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300' : unread ? 'font-semibold text-ink hover:bg-hover' : 'text-ink-2 hover:bg-hover', c.muted && 'opacity-60')}>
      {isDm ? (
        <span className="relative shrink-0">
          {others[0] ? <Avatar user={others[0]} size={18} className="ring-0" /> : <Hash className="h-3.5 w-3.5" />}
          {others.length === 1 && <span className={cn('absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-canvas', online.has(others[0].id) ? 'bg-emerald-500' : 'bg-faint')} />}
        </span>
      ) : <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? '' : 'text-faint')} />}
      <span className="min-w-0 flex-1 truncate">{isDm ? dmName(c, meId) : c.name}</span>
      {c.starred && !active && <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />}
      {c.mentions > 0 && !c.muted ? (
        <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">@{c.mentions}</span>
      ) : unread ? (
        <span className="rounded-full bg-teal-500 px-1.5 text-[10px] font-bold text-white tabular-nums">{c.unread > 99 ? '99+' : c.unread}</span>
      ) : null}
    </Link>
  );
}
