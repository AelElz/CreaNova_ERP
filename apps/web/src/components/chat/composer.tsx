'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Loader2, Mic, Paperclip, SendHorizontal, Smile, Square, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Asset, ChatMessage, UserMini } from '@/lib/types';
import { uploadFileChunked } from '@/lib/upload-file';
import { useSocketCtx } from '@/lib/socket';
import { bytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/misc';
import { fileIcon } from '../dropzone';
import { EMOJI_GRID } from './message-item';
import { tr } from '@/lib/i18n';

type Pending = { key: string; file: File; progress: number; asset?: Asset; error?: string; preview?: string };
export type ComposerHandle = { addFiles: (files: File[]) => void; focus: () => void };

export const Composer = forwardRef<ComposerHandle, {
  channelId: string; parentId?: string; placeholder: string; members: UserMini[]; disabled?: boolean; onEditLast?: () => void; onSent: (message: ChatMessage) => void;
}>(function Composer({ channelId, parentId, placeholder, members, disabled, onEditLast, onSent }, ref) {
  const { socket } = useSocketCtx();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [sending, setSending] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [mention, setMention] = useState<{ q: string; start: number; index: number } | null>(null);
  const [rec, setRec] = useState<{ start: number; elapsed: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const cancelRec = useRef(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);
  const draftKey = `cnh-draft:${channelId}:${parentId ?? ''}`;

  // keep unsent drafts per conversation (per-viewer convenience)
  useEffect(() => {
    try { setText(localStorage.getItem(draftKey) ?? ''); } catch {}
  }, [draftKey]);
  useEffect(() => {
    try { text ? localStorage.setItem(draftKey, text) : localStorage.removeItem(draftKey); } catch {}
  }, [text, draftKey]);
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  const addFiles = (files: File[]) => {
    const items = files.map((file) => ({ key: `${Date.now()}-${Math.random()}`, file, progress: 0, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined }));
    setPending((p) => [...p, ...items]);
    for (const it of items) {
      uploadFileChunked(it.file, { origin: 'chat' }, (pct) => setPending((p) => p.map((x) => (x.key === it.key ? { ...x, progress: pct } : x))))
        .then((asset) => setPending((p) => p.map((x) => (x.key === it.key ? { ...x, asset, progress: 100 } : x))))
        .catch((e) => setPending((p) => p.map((x) => (x.key === it.key ? { ...x, error: (e as Error).message } : x))));
    }
  };
  useImperativeHandle(ref, () => ({ addFiles, focus: () => ta.current?.focus() }));

  const uploading = pending.some((p) => !p.asset && !p.error);
  const mentionList = mention ? [{ id: 'channel', username: 'channel', name: tr('Everyone in this conversation'), avatarKey: null, jobTitle: null, role: 'MEMBER' as const }, ...members]
    .filter((u) => (u.username + u.name).toLowerCase().includes(mention.q.toLowerCase())).slice(0, 6) : [];

  async function send(extra?: { attachmentIds: string[]; meta?: Record<string, unknown> }) {
    if (sending) return;
    const ids = extra?.attachmentIds ?? pending.filter((p) => p.asset).map((p) => p.asset!.id);
    if (!text.trim() && !ids.length) return;
    if (!extra && uploading) return toast(tr('Wait for the files to finish uploading'));
    setSending(true);
    try {
      const message = await api<ChatMessage>(`/chat/channels/${channelId}/messages`, { method: 'POST', json: { body: extra ? '' : text, parentId, attachmentIds: ids, meta: extra?.meta } });
      onSent(message);
      if (!extra) { setText(current => current === text ? '' : current); setPending([]); }
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSending(false);
      ta.current?.focus();
    }
  }

  function onChange(v: string, caret: number) {
    setText(v);
    const now = Date.now();
    if (socket && now - lastTyping.current > 2500) { socket.emit('typing', { channelId, threadId: parentId }); lastTyping.current = now; }
    const before = v.slice(0, caret);
    const m = /(^|\s)@([a-z0-9._-]*)$/i.exec(before);
    setMention(m ? { q: m[2], start: caret - m[2].length - 1, index: 0 } : null);
  }

  function pickMention(u: { username: string }) {
    if (!mention) return;
    const next = `${text.slice(0, mention.start)}@${u.username} ${text.slice(mention.start + 1 + mention.q.length)}`;
    setText(next);
    setMention(null);
    requestAnimationFrame(() => ta.current?.focus());
  }

  // ── voice notes (MediaRecorder) ──
  async function startRec() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      cancelRec.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const secs = rec ? (Date.now() - rec.start) / 1000 : 0;
        const started = startedAt.current;
        setRec(null);
        if (cancelRec.current) return;
        const dur = Math.round((Date.now() - started) / 100) / 10;
        const type = r.mimeType || 'audio/webm';
        const file = new File(chunks.current, `voice-note-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type });
        try {
          const asset = await uploadFileChunked(file, { origin: 'chat' });
          await send({ attachmentIds: [asset.id], meta: { voice: true, duration: dur || secs } });
        } catch (e) {
          toast.error(tr('Voice note failed: {error}', { error: friendlyError(e) }));
        }
      };
      recorder.current = r;
      startedAt.current = Date.now();
      r.start(250);
      setRec({ start: Date.now(), elapsed: 0 });
    } catch {
      toast.error(tr('Microphone access is blocked — allow it in the browser to record voice notes'));
    }
  }
  const startedAt = useRef(0);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setRec((r) => (r ? { ...r, elapsed: Math.floor((Date.now() - r.start) / 1000) } : r)), 250);
    return () => clearInterval(t);
  }, [rec?.start]); // eslint-disable-line react-hooks/exhaustive-deps
  const stopRec = (cancel = false) => { cancelRec.current = cancel; recorder.current?.stop(); };

  return (
    <div className="px-2 pb-[max(8px,env(safe-area-inset-bottom))] md:px-4 md:pb-4">
      <div className={cn('relative rounded-2xl border border-line bg-surface focus-within:border-teal-500/60 focus-within:ring-2 focus-within:ring-teal-500/15', disabled && 'opacity-60')}>
        {mention && mentionList.length > 0 && (
          <ul className="absolute bottom-full left-2 z-20 mb-2 w-72 overflow-hidden rounded-xl border border-line bg-card p-1 shadow-float" role="listbox" aria-label={tr('Mention someone')}>
            {mentionList.map((u, i) => (
              <li key={u.id}>
                <button onMouseDown={(e) => { e.preventDefault(); pickMention(u); }} className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm', i === mention.index && 'bg-hover')}>
                  {u.id === 'channel' ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-500/10 text-[.75rem] font-bold text-teal-600">@</span> : <Avatar user={u} size={24} />}
                  <span className="font-medium">{u.id === 'channel' ? '@channel' : u.name}</span><span className="truncate text-xs text-muted">{u.id === 'channel' ? u.name : '@' + u.username}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pending.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-line p-2">
            {pending.map((p) => {
              const I = fileIcon(p.file.type);
              return (
                <div key={p.key} className="relative flex w-48 items-center gap-2 overflow-hidden rounded-lg border border-line bg-surface p-1.5 pr-7">
                  {p.preview ? <img src={p.preview} alt="" className="h-9 w-9 rounded object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded bg-card text-teal-600"><I className="h-4 w-4" /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{p.file.name}</span>
                    <span className={cn('block text-[.75rem]', p.error ? 'text-red-500' : 'text-muted')}>{p.error ? tr('Failed') : p.asset ? bytes(p.file.size) : `${p.progress}%`}</span>
                  </span>
                  {!p.asset && !p.error && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-teal-500 transition-all" style={{ width: `${p.progress}%` }} />}
                  <button onClick={() => setPending((l) => l.filter((x) => x.key !== p.key))} className="absolute right-1 top-1 rounded p-0.5 text-muted hover:bg-hover" aria-label={tr('Remove {name}', { name: p.file.name })}><X className="h-3.5 w-3.5" /></button>
                </div>
              );
            })}
          </div>
        )}
        {rec ? (
          <div className="flex items-center gap-3 px-3 py-3">
            <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" /></span>
            <span className="text-sm font-medium tabular-nums">Recording · {Math.floor(rec.elapsed / 60)}:{String(rec.elapsed % 60).padStart(2, '0')}</span>
            <span className="flex-1" />
            <button onClick={() => stopRec(true)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-hover" aria-label={tr('Cancel recording')}><Trash2 className="h-4 w-4" />{tr('Cancel')}</button>
            <button onClick={() => stopRec(false)} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-sm font-medium text-white" aria-label={tr('Stop and send voice note')}><Square className="h-3.5 w-3.5 fill-white" />{tr('Send')}</button>
          </div>
        ) : (
          <textarea
            ref={ta}
            value={text}
            disabled={disabled}
            rows={1}
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files);
              if (files.length) { e.preventDefault(); addFiles(files); }
            }}
            onKeyDown={(e) => {
              if (mention && mentionList.length) {
                if (e.key === 'ArrowDown') { e.preventDefault(); setMention({ ...mention, index: (mention.index + 1) % mentionList.length }); return; }
                if (e.key === 'ArrowUp') { e.preventDefault(); setMention({ ...mention, index: (mention.index - 1 + mentionList.length) % mentionList.length }); return; }
                if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mentionList[mention.index]); return; }
                if (e.key === 'Escape') { setMention(null); return; }
              }
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
              if (e.key === 'ArrowUp' && !text) onEditLast?.();
            }}
            className="block max-h-[220px] w-full resize-none bg-transparent px-3.5 pt-3 text-base leading-relaxed outline-none placeholder:text-faint"
          />
        )}
        {!rec && (
          <div className="flex items-center gap-0.5 px-2 pb-2">
            <button onClick={() => fileInput.current?.click()} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-ink max-md:h-10 max-md:w-10" aria-label={tr('Attach files')}><Paperclip className="h-4 w-4" /></button>
            <div className="relative">
              <button onClick={() => setEmoji((v) => !v)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-ink max-md:h-10 max-md:w-10" aria-label={tr('Insert emoji')}><Smile className="h-4 w-4" /></button>
              {emoji && (
                <div className="absolute bottom-10 left-0 z-20 grid w-[232px] grid-cols-6 gap-0.5 rounded-xl border border-line bg-card p-2 shadow-float" onMouseLeave={() => setEmoji(false)}>
                  {EMOJI_GRID.map((em) => <button key={em} onClick={() => { setText((t) => t + em); setEmoji(false); ta.current?.focus(); }} className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-hover">{em}</button>)}
                </div>
              )}
            </div>
            <button onClick={startRec} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-ink max-md:h-10 max-md:w-10" aria-label={tr('Record a voice note')} title={tr('Record a voice note')}><Mic className="h-4 w-4" /></button>
            <span className="ml-2 hidden text-[.75rem] text-muted 2xl:block"><kbd className="kbd">{tr('Enter')}</kbd> {tr('send')} · <kbd className="kbd">{tr('Shift')}</kbd>+<kbd className="kbd">{tr('Enter')}</kbd> {tr('new line')} · <kbd className="kbd">@</kbd> {tr('mention')}</span>
            <span className="flex-1" />
            <button onClick={() => send()} disabled={sending || uploading || (!text.trim() && !pending.some((p) => p.asset))}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-card transition active:scale-95 motion-reduce:active:scale-100 disabled:opacity-40 max-md:h-10 max-md:w-10" aria-label={tr('Send message')}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
            </button>
          </div>
        )}
        <input ref={fileInput} type="file" multiple hidden onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </div>
    </div>
  );
});
