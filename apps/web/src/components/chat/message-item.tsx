'use client';
import { useRef, useState } from 'react';
import { Dialog } from '../ui/dialog';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Clapperboard, Copy, Link2, MessageSquareReply, MoreHorizontal, Pencil, Pin, SmilePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { ChatMessage } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/misc';
import { Menu, MenuItem, MenuSeparator } from '../ui/menu';
import { useConfirm } from '../confirm';
import { RichText } from './rich-text';
import { Attachments } from './attachments';
import { locale, tr } from '@/lib/i18n';

export const QUICK = ['👍', '❤️', '😂', '🔥', '👀', '✅'];
export const EMOJI_GRID = ['👍', '👎', '❤️', '🔥', '😂', '😮', '😢', '😡', '🎉', '👏', '🙏', '💯', '✅', '❌', '👀', '🤝', '💪', '🚀', '⭐', '🎬', '📸', '🎥', '🎨', '✂️', '🎧', '🎵', '☕', '🤔', '😎', '🥳'];

const time = (d: string) => new Date(d).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

export function MessageItem({
  m, compact, onReply, onEdit, editing, inThread,
}: { m: ChatMessage; compact: boolean; onReply?: (m: ChatMessage) => void; onEdit?: (m: ChatMessage | null) => void; editing?: boolean; inThread?: boolean }) {
  const me = useMe();
  const confirm = useConfirm();
  const [picker, setPicker] = useState(false);
  const [sheet, setSheet] = useState(false);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPress = () => {
    press.current = setTimeout(() => { navigator.vibrate?.(12); setSheet(true); }, 420);
  };
  const endPress = () => { if (press.current) clearTimeout(press.current); };
  const [draft, setDraft] = useState(m.body);
  const mine = m.authorId === me.id;
  const react = useMutation({ mutationFn: (emoji: string) => api(`/chat/messages/${m.id}/reactions`, { method: 'POST', json: { emoji } }) });
  const pin = useMutation({ mutationFn: () => api(`/chat/messages/${m.id}/pin`, { method: 'POST' }), onSuccess: () => toast.success(m.pinned ? tr('Unpinned') : tr('Pinned to the channel')) });
  const save = useMutation({ mutationFn: () => api(`/chat/messages/${m.id}`, { method: 'PATCH', json: { body: draft } }), onSuccess: () => onEdit?.(null), onError: (e) => toast.error(friendlyError(e)) });
  const del = useMutation({ mutationFn: () => api(`/chat/messages/${m.id}`, { method: 'DELETE' }) });

  if (m.kind === 'SYSTEM') {
    return (
      <div className="flex items-center gap-2 px-5 py-1 text-xs text-muted">
        <span className="h-px w-4 bg-line" /><span className="font-medium text-ink-2">{m.author.name}</span> {m.body} <span className="text-faint">· {time(m.createdAt)}</span>
      </div>
    );
  }
  if (m.kind === 'DELIVERY') {
    return (
      <div className="px-5 py-1.5">
        <Link href={`/deliveries/${m.meta?.submissionId}`} className="flex max-w-[460px] items-center gap-3 rounded-xl border border-teal-500/30 bg-teal-500/5 px-3 py-2.5 hover:bg-teal-500/10">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500 text-white"><Clapperboard className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted"><span className="font-medium text-ink-2">{m.author.name}</span> posted a delivery · {time(m.createdAt)}</span>
            <span className="block truncate text-sm font-semibold">{m.body}{(m.meta?.version ?? 0) > 1 ? ` · v${m.meta?.version}` : ''}</span>
          </span>
          <span className="text-xs font-medium text-teal-600">Review →</span>
        </Link>
      </div>
    );
  }

  const groups = Object.entries(m.reactions.reduce<Record<string, string[]>>((acc, r) => ((acc[r.emoji] ??= []).push(r.userId), acc), {}));
  const deleted = !!m.deletedAt;

  return (
    <div id={`m-${m.id}`}
      onTouchStart={deleted || editing ? undefined : startPress} onTouchEnd={endPress} onTouchMove={endPress} onContextMenu={(e) => { if (window.matchMedia('(hover: none)').matches && !deleted) { e.preventDefault(); setSheet(true); } }}
      className={cn('no-callout group relative flex items-end gap-2 px-3 md:px-5', mine && 'flex-row-reverse', compact ? 'py-0.5' : 'mt-2 pt-1.5 pb-0.5', m.pinned && 'bg-amber-500/5', editing && 'bg-teal-500/5')}>
      <div className="w-8 shrink-0">
        {compact ? <span className="invisible block pt-1 text-right text-[.6875rem] tabular-nums text-faint group-hover:visible">{time(m.createdAt)}</span> : <Link href={`/u/${m.author.username}`}><Avatar user={m.author} size={32} /></Link>}
      </div>
      <div data-message-bubble={m.id} className={cn('min-w-0 max-w-[calc(100%-3rem)] rounded-2xl px-3.5 py-2.5 md:max-w-[85%]', mine ? 'rounded-br-md bg-surface' : 'rounded-bl-md bg-emerald-50 dark:bg-teal-50', editing && 'flex-1')}>
        {!compact && (
          <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm">
            <Link href={`/u/${m.author.username}`} className="font-semibold hover:underline">{m.author.name}</Link>
            <span className="text-[.75rem] text-faint" title={new Date(m.createdAt).toLocaleString(locale())}>{time(m.createdAt)}</span>
            {m.pinned && <span className="inline-flex items-center gap-0.5 text-[.75rem] font-medium text-amber-600"><Pin className="h-3 w-3" />{tr('Pinned')}</span>}
          </p>
        )}
        {deleted ? (
          <p className="text-sm italic text-faint">{tr('This message was deleted.')}</p>
        ) : editing ? (
          <form onSubmit={(e) => { e.preventDefault(); if (draft.trim()) save.mutate(); }} className="mt-1">
            <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={2}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (draft.trim()) save.mutate(); } if (e.key === 'Escape') onEdit?.(null); }}
              className="w-full resize-none rounded-lg border border-teal-500 bg-card px-3 py-2 text-base outline-none" />
            <p className="text-[.75rem] text-muted">{tr('Enter to save · Esc to cancel')}</p>
          </form>
        ) : (
          <>
            {m.body && <div className="whitespace-pre-wrap break-words text-base leading-[1.55] text-ink"><RichText text={m.body} meUsername={me.username} />{m.editedAt && <span className="ml-1 text-[.75rem] text-faint">(edited)</span>}</div>}
            <Attachments items={m.attachments} voiceDuration={m.meta?.duration} />
          </>
        )}
        {groups.length > 0 && !deleted && (
          <div className="mt-1 flex flex-wrap gap-1">
            {groups.map(([emoji, users]) => (
              <button key={emoji} onClick={() => react.mutate(emoji)} aria-pressed={users.includes(me.id)}
                className={cn('inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs transition active:scale-95', users.includes(me.id) ? 'border-teal-500/50 bg-teal-500/10 text-teal-700 dark:text-teal-300' : 'border-line bg-card hover:bg-hover')}>
                <span>{emoji}</span><span className="font-semibold tabular-nums">{users.length}</span>
              </button>
            ))}
          </div>
        )}
        {!inThread && m.replyCount > 0 && (
          <button onClick={() => onReply?.(m)} className="mt-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-medium text-teal-600 hover:bg-teal-500/10">
            <MessageSquareReply className="h-3.5 w-3.5" />{m.replyCount} {m.replyCount === 1 ? 'reply' : 'replies'}
            {m.lastReplyAt && <span className="font-normal text-faint">· last {timeAgo(m.lastReplyAt)}</span>}
          </button>
        )}
      </div>

      {/* hover toolbar */}
      {!deleted && !editing && (
        <div className="hover-toolbar absolute -top-3 right-4 hidden items-center gap-0.5 rounded-lg border border-line bg-card p-0.5 shadow-float group-hover:flex group-focus-within:flex">
          {QUICK.slice(0, 3).map((e) => (
            <button key={e} onClick={() => react.mutate(e)} className="flex h-7 w-7 items-center justify-center rounded-md text-base hover:bg-hover" aria-label={tr('React {emoji}', { emoji: e })}>{e}</button>
          ))}
          <div className="relative">
            <button onClick={() => setPicker((p) => !p)} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink" aria-label={tr('Add reaction')}><SmilePlus className="h-4 w-4" /></button>
            {picker && (
              <div className="absolute right-0 top-8 z-20 grid w-[232px] grid-cols-6 gap-0.5 rounded-xl border border-line bg-card p-2 shadow-float" onMouseLeave={() => setPicker(false)}>
                {EMOJI_GRID.map((e) => <button key={e} onClick={() => { react.mutate(e); setPicker(false); }} className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-hover">{e}</button>)}
              </div>
            )}
          </div>
          {!inThread && onReply && <button onClick={() => onReply(m)} className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink" aria-label={tr('Reply in thread')} title={tr('Reply in thread')}><MessageSquareReply className="h-4 w-4" /></button>}
          <Menu trigger={<button className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink" aria-label={tr('More actions')}><MoreHorizontal className="h-4 w-4" /></button>}>
            <MenuItem icon={<Pin />} onSelect={() => pin.mutate()}>{m.pinned ? tr('Unpin') : tr('Pin to channel')}</MenuItem>
            <MenuItem icon={<MessageSquareReply />} onSelect={() => navigator.clipboard?.writeText(`${location.origin}/chat/${m.channelId}?m=${m.id}`).then(() => toast.success(tr('Link copied')))}>{tr('Copy link')}</MenuItem>
            {mine && m.kind === 'TEXT' && m.body && <MenuItem icon={<Pencil />} onSelect={() => { setDraft(m.body); onEdit?.(m); }}>{tr('Edit')}</MenuItem>}
            {(mine || me.role === 'ADMIN') && (
              <>
                <MenuSeparator />
                <MenuItem icon={<Trash2 />} danger onSelect={async () => (await confirm({ title: tr('Delete this message?'), message: tr('It will be removed for everyone in the conversation.'), confirmLabel: tr('Delete'), danger: true })) && del.mutate()}>{tr('Delete')}</MenuItem>
              </>
            )}
          </Menu>
        </div>
      )}

      {/* long-press action sheet (phones) */}
      <Dialog open={sheet} onOpenChange={setSheet} title={tr('Message')}>
        <div className="mb-4 flex justify-between gap-1">
          {EMOJI_GRID.slice(0, 7).map((e) => (
            <button key={e} onClick={() => { react.mutate(e); setSheet(false); }} className="touch-press flex h-12 w-12 items-center justify-center rounded-full bg-surface text-[22px]" aria-label={tr('React {emoji}', { emoji: e })}>{e}</button>
          ))}
        </div>
        <ul className="-mx-1 overflow-hidden rounded-xl border border-line">
          {[
            !inThread && onReply ? { icon: MessageSquareReply, label: tr('Reply in thread'), run: () => onReply(m) } : null,
            m.body ? { icon: Copy, label: tr('Copy text'), run: () => navigator.clipboard?.writeText(m.body).then(() => toast.success(tr('Copied'))) } : null,
            { icon: Link2, label: tr('Copy link'), run: () => navigator.clipboard?.writeText(`${location.origin}/chat/${m.channelId}?m=${m.id}`).then(() => toast.success(tr('Link copied'))) },
            { icon: Pin, label: m.pinned ? tr('Unpin') : tr('Pin to channel'), run: () => pin.mutate() },
            mine && m.kind === 'TEXT' && m.body ? { icon: Pencil, label: tr('Edit'), run: () => { setDraft(m.body); onEdit?.(m); } } : null,
            mine || me.role === 'ADMIN' ? { icon: Trash2, label: tr('Delete'), danger: true, run: async () => (await confirm({ title: tr('Delete this message?'), message: tr('It will be removed for everyone in the conversation.'), confirmLabel: tr('Delete'), danger: true })) && del.mutate() } : null,
          ].filter(Boolean).map((a) => {
            const A = a as { icon: typeof Pin; label: string; run: () => void; danger?: boolean };
            return (
              <li key={A.label} className="border-b border-line/60 last:border-0">
                <button onClick={() => { setSheet(false); setTimeout(A.run, 150); }} className={cn('touch-press flex w-full items-center gap-3 px-4 py-3.5 text-left text-base', A.danger ? 'text-red-500' : 'text-ink')}>
                  <A.icon className="h-5 w-5 opacity-70" />{A.label}
                </button>
              </li>
            );
          })}
        </ul>
      </Dialog>
    </div>
  );
}

export function dayLabel(d: Date) {
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return tr('Today');
  if (d.toDateString() === y.toDateString()) return tr('Yesterday');
  return d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
}
