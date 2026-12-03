'use client';
import { Fragment, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import {
  BellOff, ChevronLeft, ExternalLink, FileStack, LogOut, MoreHorizontal, Phone, Pin, Star, UploadCloud, UserPlus, Users, Video, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { ChannelDetail, ChatMessage, User } from '@/lib/types';
import { useMe } from '@/lib/session';
import { useSocketCtx, useSocketEvent } from '@/lib/socket';
import { bytes, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Avatar, Skeleton, Spinner } from '@/components/ui/misc';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MessageItem, dayLabel } from '@/components/chat/message-item';
import { Composer, type ComposerHandle } from '@/components/chat/composer';
import { channelIcon, dmName } from '@/components/chat/chat-sidebar';
import { CallStage, useCall } from '@/components/chat/call';
import { AssetThumb, AssetViewer } from '@/components/asset-tile';
import { plural, tr } from '@/lib/i18n';

type Page = { items: ChatMessage[]; hasMore: boolean };
type Panel = null | { kind: 'details' } | { kind: 'thread'; id: string } | { kind: 'members' } | { kind: 'pins' } | { kind: 'files' };

export default function ConversationPage() {
  return <Suspense fallback={<div className="flex h-full items-center justify-center"><Spinner /></div>}><Conversation /></Suspense>;
}

function Conversation() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const qc = useQueryClient();
  const { socket, online } = useSocketCtx();
  const [panel, selectPanel] = useState<Panel>(params.get('thread') ? { kind: 'thread', id: params.get('thread')! } : null);
  // Keep the outgoing view alive while the rail settles back into place.
  const [lastPanel, setLastPanel] = useState<Panel>(panel);
  const displayedPanel = panel ?? lastPanel;
  function setPanel(next: Panel) {
    if (next) setLastPanel(next);
    selectPanel(next);
  }
  useEffect(() => {
    if (panel || !lastPanel) return;
    const release = window.setTimeout(() => setLastPanel(null), 340);
    return () => window.clearTimeout(release);
  }, [panel, lastPanel]);
  const [editing, setEditing] = useState<string | null>(null);
  const [typing, setTyping] = useState<Record<string, { name: string; at: number; threadId: string | null }>>({});
  const [dragging, setDragging] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const prevHeight = useRef(0);
  const call = useCall(id);

  const detail = useQuery({ queryKey: ['chat', 'channel', id], queryFn: () => api<ChannelDetail>(`/chat/channels/${id}`) });
  const msgs = useInfiniteQuery({
    queryKey: ['chat', 'messages', id],
    queryFn: ({ pageParam }) => api<Page>(`/chat/channels/${id}/messages${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: '' as string,
    getNextPageParam: (last) => (last.hasMore ? last.items[0]?.createdAt : undefined),
  });
  const ch = detail.data;
  // pages come newest-first; render oldest → newest
  const list = useMemo(() => (msgs.data?.pages ?? []).slice().reverse().flatMap((p) => p.items), [msgs.data]);
  const lastReadAt = useRef<string | null>(null);

  // mark as read when opened / new messages arrive while viewing
  const markRead = useMutation({ mutationFn: () => api(`/chat/channels/${id}/read`, { method: 'POST' }) });
  useEffect(() => {
    lastReadAt.current = null;
    stickToBottom.current = true;
  }, [id]);
  useEffect(() => {
    if (ch?.isMember && document.visibilityState === 'visible') markRead.mutate();
  }, [id, ch?.isMember, list.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // live updates
  function appendMessage(message: ChatMessage) {
    qc.setQueryData<InfiniteData<Page>>(['chat', 'messages', message.channelId], data => {
      if (!data || data.pages.some(page => page.items.some(item => item.id === message.id))) return data;
      const [latest, ...older] = data.pages;
      return { ...data, pages: [{ ...latest, items: [...latest.items, message] }, ...older] };
    });
  }
  useSocketEvent<ChatMessage>('message:new', (m) => {
    if (m.channelId !== id) return;
    if (m.parentId) { qc.invalidateQueries({ queryKey: ['chat', 'thread', m.parentId] }); return; }
    const el = scroller.current;
    stickToBottom.current = !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    appendMessage(m);
    setTyping((t) => { const n = { ...t }; delete n[m.authorId]; return n; });
  });
  useSocketEvent<ChatMessage>('message:updated', (m) => {
    if (m.channelId !== id) return;
    qc.setQueryData<InfiniteData<Page>>(['chat', 'messages', id], (d) => (d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((x) => (x.id === m.id ? m : x)) })) } : d));
    qc.invalidateQueries({ queryKey: ['chat', 'thread', m.parentId ?? m.id] });
    if (m.pinned !== undefined) qc.invalidateQueries({ queryKey: ['chat', 'pins', id] });
  });
  useSocketEvent<{ channelId: string; userId: string; name: string; threadId: string | null }>('typing', (t) => {
    if (t.channelId !== id || t.userId === me.id) return;
    setTyping((prev) => ({ ...prev, [t.userId]: { name: t.name, at: Date.now(), threadId: t.threadId } }));
  });
  useSocketEvent<{ channelId: string }>('channel:updated', (d) => d.channelId === id && qc.invalidateQueries({ queryKey: ['chat', 'channel', id] }));
  useEffect(() => {
    const t = setInterval(() => setTyping((prev) => Object.fromEntries(Object.entries(prev).filter(([, v]) => Date.now() - v.at < 4000))), 1000);
    return () => clearInterval(t);
  }, []);

  // scrolling: stick to bottom for new messages, keep position when loading older ones, deep-link ?m=
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prevHeight.current && el.scrollTop < 50 && !stickToBottom.current) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
    prevHeight.current = el.scrollHeight;
  }, [list.length]);
  useSentBubbleMotion(scroller, id, msgs.data ? list : undefined, me.id);
  const target = params.get('m');
  useEffect(() => {
    if (!target || !list.length) return;
    const el = document.getElementById(`m-${target}`);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('bg-teal-500/10'); setTimeout(() => el.classList.remove('bg-teal-500/10'), 2500); stickToBottom.current = false; }
  }, [target, list.length]);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (el.scrollTop < 120 && msgs.hasNextPage && !msgs.isFetchingNextPage) { prevHeight.current = el.scrollHeight; msgs.fetchNextPage(); }
  };

  const prefs = useMutation({
    mutationFn: (p: { muted?: boolean; starred?: boolean }) => api(`/chat/channels/${id}/prefs`, { method: 'PATCH', json: p }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['chat'] }); },
  });
  const leave = useMutation({
    mutationFn: () => api(`/chat/channels/${id}/leave`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['chat'] }); router.push('/chat'); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const join = useMutation({ mutationFn: () => api(`/chat/channels/${id}/join`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['chat'] }) });

  if (detail.isLoading) return <ConversationSkeleton />;
  if (!ch) return <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted">{tr('This conversation doesn’t exist or you’re not in it.')}</div>;

  const isDm = ch.type === 'DIRECT';
  const title = isDm ? dmName(ch, me.id) : ch.name;
  const Icon = channelIcon(ch);
  const presence = new Set([...ch.online, ...online]);
  const other = isDm && ch.members.length === 2 ? ch.members.find((m) => m.id !== me.id) : null;
  const typers = Object.values(typing).filter((t) => !t.threadId).map((t) => t.name);
  const lastMine = [...list].reverse().find((m) => m.authorId === me.id && m.kind === 'TEXT' && !m.deletedAt && m.body);
  const unreadFrom = lastReadAt.current;

  return (
    <div className="relative flex h-full bg-canvas">
      <div className="relative flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = Array.from(e.dataTransfer.files); if (f.length) composer.current?.addFiles(f); }}>
        <title>{`${isDm ? title : '#' + title} · Chat · CreaNova Hub`}</title>
        {/* header */}
        <header className="safe-top flex shrink-0 items-center gap-1.5 border-b border-line px-2 md:px-3 [&>*]:shrink-0 [&>div.min-w-0]:shrink" style={{ minHeight: 'calc(62px + env(safe-area-inset-top))' }}>
          <Link href="/chat" className="touch-press flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-hover md:hidden" aria-label={tr('Back to conversations')}><ChevronLeft className="h-6 w-6" /></Link>
          {other ? (
            <span className="relative"><Avatar user={other} size={34} /><span className={cn('absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas', presence.has(other.id) ? 'bg-emerald-500' : 'bg-faint')} /></span>
          ) : <Icon className="h-4 w-4 text-muted" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{title}</p>
            {ch.topic && !isDm && <p className="truncate text-xs text-muted">{ch.topic}</p>}
            {other && <p className="text-xs text-muted">{presence.has(other.id) ? tr('Online') : tr('Offline')}{other.jobTitle ? ` · ${other.jobTitle}` : ''}</p>}
          </div>
          {call.participants.length > 0 && !call.inCall && (
            <button onClick={() => call.join(false)} className="hidden items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/20 sm:flex">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />{call.participants.length} in call · Join
            </button>
          )}
          {!call.inCall && (
            <>
              <IconBtn label={tr('Start a voice call')} onClick={() => call.join(false)}><Phone className="h-4 w-4" /></IconBtn>
              <IconBtn label={tr('Start a video call')} onClick={() => call.join(true)}><Video className="h-4 w-4" /></IconBtn>
            </>
          )}
          <IconBtn className="max-md:hidden" label={tr('Pinned messages')} active={panel?.kind === 'pins'} onClick={() => setPanel(panel?.kind === 'pins' ? null : { kind: 'pins' })}>
            <Pin className="h-4 w-4" />{ch.pinnedCount > 0 && <span className="ml-0.5 text-[.75rem] font-semibold">{ch.pinnedCount}</span>}
          </IconBtn>
          <IconBtn className="max-md:hidden" label={tr('Shared files')} active={panel?.kind === 'files'} onClick={() => setPanel(panel?.kind === 'files' ? null : { kind: 'files' })}><FileStack className="h-4 w-4" /></IconBtn>
          <IconBtn className="max-sm:hidden" label="Members" active={panel?.kind === 'members'} onClick={() => setPanel(panel?.kind === 'members' ? null : { kind: 'members' })}>
            <Users className="h-4 w-4" /><span className="ml-0.5 text-[.75rem] font-semibold">{ch.members.length}</span>
          </IconBtn>
          <Menu trigger={<button className="rounded-lg p-2 text-muted hover:bg-hover hover:text-ink" aria-label={tr('Conversation options')}><MoreHorizontal className="h-4 w-4" /></button>}>
            <MenuItem icon={<Users />} onSelect={() => setPanel({ kind: 'details' })}>{tr('Conversation details')}</MenuItem>
            <MenuItem icon={<Pin />} onSelect={() => setPanel({ kind: 'pins' })}>Pinned messages{ch.pinnedCount ? ` · ${ch.pinnedCount}` : ''}</MenuItem>
            <MenuItem icon={<FileStack />} onSelect={() => setPanel({ kind: 'files' })}>{tr('Shared files')}</MenuItem>
            <MenuItem icon={<Users />} onSelect={() => setPanel({ kind: 'members' })}>{tr('Members')} · {ch.members.length}</MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Star />} onSelect={() => prefs.mutate({ starred: !ch.starred })}>{ch.starred ? tr('Remove from starred') : tr('Star conversation')}</MenuItem>
            <MenuItem icon={<BellOff />} onSelect={() => prefs.mutate({ muted: !ch.muted })}>{ch.muted ? tr('Unmute') : tr('Mute notifications')}</MenuItem>
            {!isDm && <MenuItem icon={<UserPlus />} onSelect={() => setAddOpen(true)}>{tr('Add people')}</MenuItem>}
            {ch.project && <MenuItem icon={<ExternalLink />} onSelect={() => router.push(`/projects/${ch.project!.slug}`)}>{tr('Open project')}</MenuItem>}
            {ch.type !== 'PROJECT' && ch.isMember && !(isDm && ch.members.length <= 2) && (<><MenuSeparator /><MenuItem icon={<LogOut />} danger onSelect={() => leave.mutate()}>Leave {isDm ? 'conversation' : 'channel'}</MenuItem></>)}
          </Menu>
        </header>

        {call.inCall && <CallStage call={call} />}

        {/* messages */}
        <div ref={scroller} onScroll={onScroll} className="flex-1 overflow-y-auto pb-2" role="log" aria-live="polite" aria-label={tr('Messages in {title}', { title })}>
          {msgs.isFetchingNextPage && <div className="flex justify-center py-3"><Spinner className="h-4 w-4" /></div>}
          {!list.length && !msgs.hasNextPage && !msgs.isLoading && (
            <div className="px-5 pb-4 pt-10">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600">{other ? <Avatar user={other} size={48} /> : <Icon className="h-6 w-6" />}</span>
              <h2 className="headline text-xl">{isDm ? title : tr('Welcome to #{title}', { title })}</h2>
              <p className="mt-1 text-sm text-muted">{isDm ? tr('This is the beginning of your conversation with {title}.', { title }) : ch.topic ?? tr('This is the very beginning of the channel.')}</p>
            </div>
          )}
          {msgs.isLoading && <div className="space-y-4 p-5">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="flex gap-3"><Skeleton className="h-8 w-8 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3 w-40" /><Skeleton className="h-3 w-3/4" /></div></div>)}</div>}
          {list.map((m, i) => {
            const prev = list[i - 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const compact = !newDay && !!prev && prev.authorId === m.authorId && prev.kind === 'TEXT' && m.kind === 'TEXT' && +new Date(m.createdAt) - +new Date(prev.createdAt) < 5 * 60_000;
            const showNew = unreadFrom && prev && new Date(prev.createdAt) <= new Date(unreadFrom) && new Date(m.createdAt) > new Date(unreadFrom) && m.authorId !== me.id;
            return (
              <Fragment key={m.id}>
                {newDay && <div className="my-3 flex items-center gap-3 px-5"><span className="h-px flex-1 bg-line" /><span className="rounded-full border border-line px-2.5 py-0.5 text-[.75rem] font-medium text-muted">{dayLabel(new Date(m.createdAt))}</span><span className="h-px flex-1 bg-line" /></div>}
                {showNew && <div className="my-2 flex items-center gap-2 px-5"><span className="h-px flex-1 bg-orange-500/60" /><span className="text-[.75rem] font-semibold text-orange-500">{tr('New')}</span></div>}
                <MessageItem m={m} compact={compact} editing={editing === m.id} onEdit={(x) => setEditing(x?.id ?? null)} onReply={(x) => setPanel({ kind: 'thread', id: x.id })} />
              </Fragment>
            );
          })}
        </div>
        <div className="h-5 px-5 text-xs text-muted" aria-live="polite">
          {typers.length > 0 && <span className="inline-flex items-center gap-1.5"><TypingDots />{typers.slice(0, 3).join(', ')} {typers.length === 1 ? 'is' : 'are'} typing…</span>}
        </div>
        {ch.isMember || ch.type === 'PUBLIC' ? (
          <Composer onSent={appendMessage} ref={composer} channelId={id} placeholder={isDm ? tr('Message {title}', { title }) : tr('Message #{title}', { title })} members={ch.members.filter((m) => m.id !== me.id)} disabled={ch.archived}
            onEditLast={() => lastMine && setEditing(lastMine.id)} />
        ) : (
          <div className="m-4 flex items-center justify-between rounded-xl border border-line bg-surface p-3 text-sm">You’re previewing #{ch.name}.<Button size="sm" onClick={() => join.mutate()}>{tr('Join channel')}</Button></div>
        )}
        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-teal-500 bg-teal-500/10 backdrop-blur-sm">
            <UploadCloud className="mb-2 h-8 w-8 text-teal-600" /><p className="text-base font-semibold text-teal-700 dark:text-teal-300">Drop to share in {isDm ? title : '#' + title}</p>
          </div>
        )}
      </div>

      <div className="conversation-rail" data-content={displayedPanel?.kind} data-open={!!panel} data-wide={!!panel && panel.kind !== 'details'}>
        <aside aria-label={tr('Conversation details')} inert={!!panel && panel.kind !== 'details'}
          className="absolute inset-0 overflow-y-auto border-l border-line bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            {other ? <Avatar user={other} size={52} /> : <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Icon size={22} /></span>}
            {panel && <button aria-label={tr('Close panel')} className="rounded-lg p-2 hover:bg-hover xl:hidden" onClick={() => setPanel(null)}><X size={18} /></button>}
          </div>
          <h2 className="mt-3 break-words text-lg font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 break-words text-sm text-muted">{other ? '@' + other.username : ch.topic || tr('Conversation details')}</p>
          {other && <Link href={`/u/${other.username}`} className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium hover:bg-hover">{tr('View profile')}<ExternalLink size={13} /></Link>}
          <div className="mt-6 space-y-1 border-t border-line pt-4">
            {([{kind:'members',label:'Members',Icon:Users,count:ch.members.length},{kind:'files',label:'Shared files',Icon:FileStack},{kind:'pins',label:'Pinned messages',Icon:Pin,count:ch.pinnedCount}] as const).map(item =>
              <button key={item.kind} onClick={() => setPanel({kind:item.kind})} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-hover"><item.Icon size={16} className="text-muted" /><span className="flex-1">{tr(item.label)}</span>{'count' in item && item.count}</button>)}
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <button disabled={prefs.isPending} onClick={() => prefs.mutate({starred:!ch.starred})} className="flex min-h-11 items-center gap-3 text-sm"><Star size={16} className={ch.starred ? 'fill-current text-teal-600' : 'text-muted'} />{ch.starred ? tr('Remove from starred') : tr('Star conversation')}</button>
            <button disabled={prefs.isPending} onClick={() => prefs.mutate({muted:!ch.muted})} className="flex min-h-11 items-center gap-3 text-sm"><BellOff size={16} className="text-muted" />{ch.muted ? tr('Unmute') : tr('Mute notifications')}</button>
          </div>
        </aside>
        <aside className="conversation-tools absolute inset-0 flex flex-col border-l border-line bg-canvas"
          inert={!panel || panel.kind === 'details'}>
          <div key={displayedPanel?.kind} className="conversation-tool-body flex min-h-0 flex-1 flex-col">
          {displayedPanel?.kind === 'thread' && <ThreadPanel id={displayedPanel.id} channelId={id} members={ch.members} onClose={() => setPanel(null)} typing={Object.values(typing).filter((t) => t.threadId === displayedPanel.id).map((t) => t.name)} />}
          {displayedPanel?.kind === 'members' && <MembersPanel ch={ch} presence={presence} onClose={() => setPanel(null)} onAdd={() => setAddOpen(true)} />}
          {displayedPanel?.kind === 'pins' && <PinsPanel channelId={id} onClose={() => setPanel(null)} onJump={(mid) => router.replace(`/chat/${id}?m=${mid}`)} />}
          {displayedPanel?.kind === 'files' && <FilesPanel channelId={id} onClose={() => setPanel(null)} />}
          </div>
        </aside>
      </div>
      <AddPeopleDialog open={addOpen} onOpenChange={setAddOpen} ch={ch} />
    </div>
  );
}

function IconBtn({ label, onClick, active, children, className }: { label: string; onClick: () => void; active?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} aria-pressed={active}
      className={cn('flex h-8 items-center rounded-lg px-2 text-muted transition hover:bg-hover hover:text-ink max-md:h-11 max-md:px-2.5', active && 'bg-teal-500/10 text-teal-700 dark:text-teal-300', className)}>
      {children}
    </button>
  );
}

function TypingDots() {
  return <span className="inline-flex gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="h-1 w-1 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />)}</span>;
}

function ConversationSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 items-center gap-2 border-b border-line px-4"><Skeleton className="h-4 w-4" /><Skeleton className="h-4 w-40" /></div>
      <div className="flex-1 space-y-5 p-5">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="flex gap-3"><Skeleton className="h-8 w-8 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3 w-32" /><Skeleton className="h-3 w-2/3" /></div></div>)}</div>
    </div>
  );
}

function PanelHeader({ title, onClose, children }: { title: string; onClose: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
      <h3 className="flex-1 text-base font-semibold">{title}</h3>{children}
      <button onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-hover" aria-label={tr('Close panel')}><X className="h-4 w-4" /></button>
    </div>
  );
}

// Compare the tail after layout so history loads, pagination and socket echoes stay still.
function useSentBubbleMotion(container: React.RefObject<HTMLDivElement | null>, conversation: string, messages: ChatMessage[] | undefined, viewer: string) {
  const previous = useRef<{ conversation: string; tail?: string } | null>(null);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = messages ? { conversation, tail: messages.at(-1)?.id } : null;
    if (!messages || before?.conversation !== conversation || before.tail === messages.at(-1)?.id) return;
    const index = before.tail ? messages.findIndex(item => item.id === before.tail) : -1;
    if (before.tail && index < 0) return;
    const list = container.current;
    if (!list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const message of messages.slice(index + 1)) {
      if (message.authorId !== viewer || message.kind !== 'TEXT') continue;
      const bubble = list.querySelector<HTMLElement>(`[data-message-bubble="${CSS.escape(message.id)}"]`);
      if (!bubble?.animate) continue;
      bubble.animate([
        { opacity: .28, transform: 'translate(4px, 30px) scale(.93)', transformOrigin: 'right bottom' },
        { opacity: 1, transform: 'none', transformOrigin: 'right bottom' },
      ], { duration: 310, easing: 'cubic-bezier(.2,.88,.27,1)' });
    }
  }, [container, conversation, messages, viewer]);
}

function ThreadPanel({ id, channelId, members, onClose, typing }: { id: string; channelId: string; members: ChannelDetail['members']; onClose: () => void; typing: string[] }) {
  const me = useMe();
  const [editing, setEditing] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['chat', 'thread', id], queryFn: () => api<{ root: ChatMessage; replies: ChatMessage[] }>(`/chat/messages/${id}/thread`) });
  const qc = useQueryClient();
  const replies = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [q.data?.replies.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !editing && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, editing]);
  useSentBubbleMotion(replies, id, q.data?.replies, me.id);
  return (
    <>
      <PanelHeader title={tr('Thread')} onClose={onClose} />
      <div ref={replies} className="flex-1 overflow-y-auto pb-2">
        {q.isLoading ? <div className="p-5"><Spinner /></div> : q.data && (
          <>
            <MessageItem m={q.data.root} compact={false} inThread />
            <div className="my-2 flex items-center gap-2 px-5 text-[.75rem] font-medium text-muted"><span>{q.data.replies.length} {q.data.replies.length === 1 ? 'reply' : 'replies'}</span><span className="h-px flex-1 bg-line" /></div>
            {q.data.replies.map((m, i) => {
              const prev = q.data!.replies[i - 1];
              const compact = !!prev && prev.authorId === m.authorId && +new Date(m.createdAt) - +new Date(prev.createdAt) < 5 * 60_000;
              return <MessageItem key={m.id} m={m} compact={compact} inThread editing={editing === m.id} onEdit={(x) => setEditing(x?.id ?? null)} />;
            })}
            <div ref={end} />
          </>
        )}
      </div>
      <div className="h-5 px-5 text-xs text-muted">{typing.length > 0 && plural(typing.length, '{names} is typing…', '{names} are typing…', { names: typing.join(', ') })}</div>
      <Composer onSent={message => {
        qc.setQueryData<typeof q.data>(['chat', 'thread', id], data =>
          !data || data.replies.some(reply => reply.id === message.id) ? data : { ...data, replies: [...data.replies, message] });
      }} channelId={channelId} parentId={id} placeholder={tr('Reply in thread…')} members={members.filter((m) => m.id !== me.id)} />
    </>
  );
}

function MembersPanel({ ch, presence, onClose, onAdd }: { ch: ChannelDetail; presence: Set<string>; onClose: () => void; onAdd: () => void }) {
  const me = useMe();
  const router = useRouter();
  const sorted = [...ch.members].sort((a, b) => Number(presence.has(b.id)) - Number(presence.has(a.id)) || a.name.localeCompare(b.name));
  const dm = useMutation({ mutationFn: (uid: string) => api<{ id: string }>('/chat/direct', { method: 'POST', json: { userIds: [uid] } }), onSuccess: (c) => router.push(`/chat/${c.id}`) });
  return (
    <>
      <PanelHeader title={`${tr('Members')} · ${ch.members.length}`} onClose={onClose}>
        {ch.type !== 'DIRECT' && ch.type !== 'PROJECT' && <Button size="sm" variant="outline" onClick={onAdd}><UserPlus className="h-3.5 w-3.5" />{tr('Add')}</Button>}
      </PanelHeader>
      <ul className="flex-1 overflow-y-auto p-2">
        {sorted.map((u) => (
          <li key={u.id} className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-hover">
            <span className="relative"><Avatar user={u} size={30} /><span className={cn('absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-canvas', presence.has(u.id) ? 'bg-emerald-500' : 'bg-faint')} /></span>
            <Link href={`/u/${u.username}`} className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{u.name}{u.id === me.id && ' (you)'}</span><span className="block truncate text-xs text-muted">{u.jobTitle ?? '@' + u.username}</span></Link>
            {u.id !== me.id && <button onClick={() => dm.mutate(u.id)} className="rounded-md px-2 py-1 text-xs font-medium text-teal-600 opacity-0 hover:bg-teal-500/10 group-hover:opacity-100 max-md:opacity-100">{tr('Message')}</button>}
          </li>
        ))}
      </ul>
      {ch.project && <Link href={`/projects/${ch.project.slug}`} className="m-3 flex items-center justify-center gap-1.5 rounded-lg border border-line py-2 text-sm font-medium hover:bg-hover"><ExternalLink className="h-3.5 w-3.5" />Open {ch.project.name}</Link>}
    </>
  );
}

function PinsPanel({ channelId, onClose, onJump }: { channelId: string; onClose: () => void; onJump: (id: string) => void }) {
  const q = useQuery({ queryKey: ['chat', 'pins', channelId], queryFn: () => api<ChatMessage[]>(`/chat/channels/${channelId}/pins`) });
  return (
    <>
      <PanelHeader title={tr('Pinned messages')} onClose={onClose} />
      <div className="flex-1 overflow-y-auto p-3">
        {!q.data?.length ? <p className="p-6 text-center text-sm text-muted">Nothing pinned yet. Hover a message → ⋯ → <b>{tr('Pin to channel')}</b> {tr('to keep it handy (briefs, links, addresses…).')}</p> : q.data.map((m) => (
          <button key={m.id} onClick={() => onJump(m.id)} className="mb-2 block w-full rounded-xl border border-line p-3 text-left hover:bg-hover">
            <p className="mb-1 flex items-center gap-2 text-xs"><Avatar user={m.author} size={18} /><span className="font-semibold">{m.author.name}</span><span className="text-faint">{timeAgo(m.createdAt)}</span></p>
            <p className="line-clamp-3 whitespace-pre-wrap text-sm">{m.body || tr('{n} attachment(s)', { n: m.attachments.length })}</p>
          </button>
        ))}
      </div>
    </>
  );
}

function FilesPanel({ channelId, onClose }: { channelId: string; onClose: () => void }) {
  const [viewing, setViewing] = useState<any>(null);
  const q = useQuery({ queryKey: ['chat', 'files', channelId], queryFn: () => api<any[]>(`/chat/channels/${channelId}/files`) });
  return (
    <>
      <PanelHeader title={tr('Shared files')} onClose={onClose} />
      <div className="flex-1 overflow-y-auto p-3">
        {!q.data?.length ? <p className="p-6 text-center text-sm text-muted">{tr('Photos, videos, voice notes and documents shared here will be listed.')}</p> : (
          <div className="grid grid-cols-3 gap-2">
            {q.data.map((a) => (
              <div key={a.id}>
                <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-square" showMeta={false} />
                <p className="mt-1 truncate text-[.75rem] text-muted" title={a.name}>{a.owner?.name} · {bytes(a.size)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

function AddPeopleDialog({ open, onOpenChange, ch }: { open: boolean; onOpenChange: (v: boolean) => void; ch: ChannelDetail }) {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users'), enabled: open });
  const add = useMutation({
    mutationFn: () => api(`/chat/channels/${ch.id}/members`, { method: 'POST', json: { userIds: picked } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['chat'] }); setPicked([]); onOpenChange(false); toast.success(tr('Added')); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const candidates = (users.data ?? []).filter((u) => !ch.members.some((m) => m.id === u.id));
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('Add people to #{name}', { name: ch.name })} icon={<UserPlus className="h-[18px] w-[18px]" />}>
      {!candidates.length ? <p className="text-sm text-muted">{tr('Everyone is already here.')}</p> : (
        <ul className="max-h-72 space-y-0.5 overflow-y-auto">
          {candidates.map((u) => (
            <li key={u.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-hover">
                <input type="checkbox" checked={picked.includes(u.id)} onChange={() => setPicked((p) => (p.includes(u.id) ? p.filter((x) => x !== u.id) : [...p, u.id]))} className="accent-teal-500" />
                <Avatar user={u} size={26} /><span className="text-sm font-medium">{u.name}</span><span className="text-xs text-muted">{u.jobTitle}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button><Button onClick={() => add.mutate()} disabled={!picked.length} loading={add.isPending}>Add {picked.length || ''}</Button></div>
    </Dialog>
  );
}
