'use client';
import { CountBadge } from '../ui/count-badge';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListFilter, SquarePen, Clapperboard, Hash, Lock, Plus, Search, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Menu, MenuItem } from '../ui/menu';
import { locale } from '@/lib/i18n';
import { api, friendlyError } from '@/lib/api';
import type { ChannelList, ChannelSummary } from '@/lib/types';
import { useMe } from '@/lib/session';
import { prefetchConversation } from '@/lib/conversation';
import { onlineNow, useSocketCtx } from '@/lib/socket';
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
  const { online, onlineKnown } = useSocketCtx();
  const qc = useQueryClient();
  const list = useChannels();
  const [filter, setFilter] = useState('');
  const [view, setView] = useState('All');
  const [browse, setBrowse] = useState(false);
  const join = useMutation({
    mutationFn: (cid: string) => api(`/chat/channels/${cid}/join`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chat'] }),
    onError: error => toast.error(friendlyError(error)),
  });
  const presence = onlineNow({ online, onlineKnown }, list.data?.online);
  const query = filter.trim().toLowerCase();
  const rows = (list.data?.channels ?? []).filter(c => {
    const name = c.type === 'DIRECT' ? dmName(c, me.id) : c.name;
    return name.toLowerCase().includes(query) && (view === 'All' ||
      (view === 'Unread' && c.unread > 0) || (view === 'Starred' && c.starred) ||
      (view === 'Direct messages' && c.type === 'DIRECT') || (view === 'Project chats' && c.type === 'PROJECT') ||
      (view === 'Channels' && (c.type === 'PUBLIC' || c.type === 'PRIVATE')));
  });
  return (
    <aside className={cn('flex h-full w-full shrink-0 flex-col border-r border-line bg-card md:w-64 2xl:w-80', className)}>
      <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-5">
        <h1 className="text-xl font-semibold tracking-tight">{tr('Conversations')}</h1>
        <Menu trigger={<button className="grid size-9 place-items-center rounded-full bg-ink text-card" aria-label={tr('New conversation')}><SquarePen size={16} /></button>}>
          <MenuItem onSelect={() => newMessage('dm')}>{tr('New message')}</MenuItem>
          <MenuItem onSelect={() => newMessage('channel')}>{tr('Create channel')}</MenuItem>
        </Menu>
      </div>
      <div className="px-4 pb-3">
        <label className="flex items-center gap-2 rounded-lg bg-surface px-3 text-muted">
          <Search size={16} aria-hidden="true" />
          <input value={filter} onChange={e => setFilter(e.target.value)} aria-label={tr('Find a conversation')} placeholder={tr('Find a conversation')} className="h-10 min-w-0 flex-1 bg-transparent text-sm text-ink" />
        </label>
        <div className="mt-3 flex items-center gap-1">
          {['All', 'Unread', 'Starred'].map(v => <button key={v} aria-pressed={v === view} onClick={() => setView(v)}
            className={cn('min-h-9 rounded-full px-2.5 text-xs font-medium', view === v ? 'bg-ink text-card' : 'text-muted hover:bg-hover')}>{tr(v)}</button>)}
          <Menu trigger={<button className="ml-auto grid size-9 place-items-center rounded-lg text-muted hover:bg-hover" aria-label={tr('Filter conversations')}><ListFilter size={16} /></button>}>
            {['All','Direct messages','Channels','Project chats'].map(v => <MenuItem key={v} onSelect={() => setView(v)}>{tr(v)}</MenuItem>)}
          </Menu>
        </div>
        {!['All','Unread','Starred'].includes(view) && <p className="mt-2 text-sm font-semibold">{tr(view)}</p>}
      </div>
      <nav aria-label={tr('Conversations')} className="min-h-0 flex-1 overflow-y-auto">
        {list.isLoading && <div className="space-y-2 p-3">{[1,2,3].map(i => <Skeleton key={i} className="h-14" />)}</div>}
        {list.isError && !list.data && <ErrorState inline what="channels" error={list.error} retry={() => list.refetch()} />}
        {rows.map(c => <Row key={c.id} c={c} active={c.id === id} meId={me.id} online={presence} />)}
        {list.data && !rows.length && <p className="px-4 py-6 text-sm text-muted">{tr('No matching conversations')}</p>}
      </nav>
      {!!list.data?.browse.length && <div className="border-t border-line p-3">
        <button onClick={() => setBrowse(!browse)} aria-expanded={browse} className="flex min-h-10 items-center gap-2 text-sm font-medium"><Plus size={16} />{tr('Browse channels')} · {list.data.browse.length}</button>
        <div className="channel-disclosure" data-open={browse} inert={!browse}><div className="min-h-0 overflow-hidden"><ul className="max-h-40 overflow-y-auto">{list.data.browse.map(b => <li key={b.id} className="flex items-center gap-2 py-1"><span className="flex-1 truncate text-sm">{b.name}</span><button disabled={join.isPending} className="rounded-lg bg-surface px-3 py-2 text-xs font-medium" onClick={() => join.mutate(b.id)}>{tr('Join')}</button></li>)}</ul></div></div>
      </div>}
    </aside>
  );
}

export function dmName(c: Pick<ChannelSummary, 'members' | 'name'>, meId: string) {
  const others = (c.members ?? []).filter((m) => m.id !== meId);
  return others.length ? others.map((m) => m.name).join(', ') : c.name;
}

function Row({ c, active, meId, online }: { c: ChannelSummary; active: boolean; meId: string; online: Set<string> }) {
  const qc = useQueryClient();
  const Icon = channelIcon(c);
  const isDm = c.type === 'DIRECT';
  const others = (c.members ?? []).filter((m) => m.id !== meId);
  const unread = c.unread > 0 && !c.muted;
  return (
    <Link href={`/chat/${c.id}`} prefetch onPointerEnter={() => prefetchConversation(qc, c.id)} aria-current={active ? 'page' : undefined}
      className={cn('flex min-h-[74px] items-center gap-3 border-t border-line/70 px-4 py-3 text-sm transition-colors',
        active ? 'bg-emerald-50 text-ink dark:bg-teal-50' : unread ? 'font-semibold text-ink hover:bg-hover' : 'text-ink-2 hover:bg-hover', c.muted && 'opacity-60')}>
      {isDm ? (
        <span className="relative shrink-0">
          {others[0] ? <Avatar user={others[0]} size={38} className="ring-0" /> : <Hash className="h-3.5 w-3.5" />}
          {others.length === 1 && <span className={cn('absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-canvas', online.has(others[0].id) ? 'bg-emerald-500' : 'bg-faint')} />}
        </span>
      ) : <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-surface text-muted"><Icon size={17} /></span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2"><span className="flex-1 truncate font-semibold">{isDm ? dmName(c, meId) : c.name}</span>
          {c.lastMessage && <time dateTime={c.lastMessage.createdAt} className="shrink-0 text-xs font-normal text-muted">{new Date(c.lastMessage.createdAt).toLocaleDateString() === new Date().toLocaleDateString() ? new Date(c.lastMessage.createdAt).toLocaleTimeString(locale(), { hour:'2-digit', minute:'2-digit' }) : new Date(c.lastMessage.createdAt).toLocaleDateString(locale(), {month:'short', day:'numeric'})}</time>}</span>
        <span className="mt-1 block truncate text-sm font-normal text-muted">{c.lastMessage ? c.lastMessage.body || tr('Attachment') : c.topic || tr('No messages yet')}</span>
      </span>
      {c.starred && !active && <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />}
      {c.mentions > 0 && !c.muted ? (
        <span className="rounded-full bg-alert px-1.5 text-[.6875rem] font-bold text-white">@{c.mentions}</span>
      ) : unread ? (
        <CountBadge count={c.unread} />
      ) : null}
    </Link>
  );
}
