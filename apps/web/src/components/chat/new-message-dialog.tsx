'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Hash, Lock, MessageSquarePlus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { User } from '@/lib/types';
import { useMe } from '@/lib/session';
import { useSocketCtx } from '@/lib/socket';
import { cn } from '@/lib/utils';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';
import { Field, Input } from '../ui/input';
import { Avatar } from '../ui/misc';
import { tr } from '@/lib/i18n';

/** Start a direct message (1:1 or group) or create a channel. */
export function NewMessageDialog({ open, onOpenChange, mode: initialMode = 'dm' }: { open: boolean; onOpenChange: (v: boolean) => void; mode?: 'dm' | 'channel' }) {
  const me = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  const { online } = useSocketCtx();
  const [mode, setMode] = useState<'dm' | 'channel'>(initialMode);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [priv, setPriv] = useState(false);
  const [loading, setLoading] = useState(false);
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users'), enabled: open });
  const people = (users.data ?? []).filter((u) => u.id !== me.id && (u.name + u.username + (u.jobTitle ?? '')).toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function go() {
    setLoading(true);
    try {
      const ch = mode === 'dm'
        ? await api<{ id: string }>('/chat/direct', { method: 'POST', json: { userIds: picked } })
        : await api<{ id: string }>('/chat/channels', { method: 'POST', json: { name, topic: topic || undefined, type: priv ? 'PRIVATE' : 'PUBLIC', memberIds: picked } });
      qc.invalidateQueries({ queryKey: ['chat'] });
      onOpenChange(false);
      setPicked([]); setName(''); setTopic(''); setQ('');
      router.push(`/chat/${ch.id}`);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={mode === 'dm' ? tr('New message') : tr('Create a channel')} icon={<MessageSquarePlus className="h-[18px] w-[18px]" />}>
      <div className="mb-4 inline-flex rounded-lg bg-surface p-0.5">
        {(['dm', 'channel'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={cn('rounded-md px-3 py-1.5 text-[13px] font-medium', mode === m ? 'bg-card text-ink shadow-sm' : 'text-muted')}>
            {m === 'dm' ? tr('Direct message') : tr('Channel')}
          </button>
        ))}
      </div>
      {mode === 'channel' && (
        <div className="mb-4 space-y-3">
          <Field label={tr('Channel name')}><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('e.g. shoot-planning')} /></Field>
          <Field label={tr('Topic (optional)')}><Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={tr('What is this channel about?')} /></Field>
          <label className="flex cursor-pointer items-center gap-2 text-[13px]">
            <input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} className="accent-teal-500" />
            {priv ? <Lock className="h-3.5 w-3.5" /> : <Hash className="h-3.5 w-3.5" />} Private — only invited people can see it
          </label>
          <p className="text-[12px] font-medium text-muted">{tr('Add people (optional)')}</p>
        </div>
      )}
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <Input autoFocus={mode === 'dm'} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search people')} className="pl-9" />
      </div>
      <ul className="max-h-64 space-y-0.5 overflow-y-auto">
        {people.map((u) => (
          <li key={u.id}>
            <button onClick={() => toggle(u.id)} className={cn('flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-hover', picked.includes(u.id) && 'bg-teal-50')}>
              <span className="relative"><Avatar user={u} size={28} />{online.has(u.id) && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{u.name}</span><span className="block truncate text-[12px] text-muted">{u.jobTitle ?? '@' + u.username}</span></span>
              {picked.includes(u.id) && <Check className="h-4 w-4 text-teal-600" />}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button>
        <Button onClick={go} loading={loading} disabled={mode === 'dm' ? !picked.length : !name.trim()}>
          {mode === 'dm' ? (picked.length > 1 ? tr('Start group ({n})', { n: picked.length + 1 }) : tr('Open conversation')) : tr('Create channel')}
        </Button>
      </div>
    </Dialog>
  );
}
