'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Globe, Lock, Share2, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Input } from './ui/input';
import { ErrorState, Spinner } from './ui/misc';

export type ShareItem = { kind: 'folder' | 'asset' | 'project'; id: string; name: string };
/** Same rule as the API: the owner of a file or an admin. (The creator of a project can also share the files delivered to it.) */
export const canShareFile = (me: { id: string; role: string }, file: { ownerId: string } | null) => !!file && (me.role === 'ADMIN' || file.ownerId === me.id);
type Shares = {
  emailReady: boolean;
  link: { id: string; url: string } | null;
  people: { id: string; email: string; member: string | null; url: string }[];
};

/** Who can open this file, folder or project: people by e-mail (each with their own link), and/or anyone with the link. */
export function ShareDialog({ item, onClose }: { item: ShareItem | null; onClose: () => void }) {
  // Keeps the last item while the dialog closes, so the title doesn't blink.
  const [last, setLast] = useState(item);
  if (item && item !== last) setLast(item);
  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()} title={tr('Share “{name}”', { name: last?.name ?? '' })} icon={<Share2 className="h-[18px] w-[18px]" />}>
      {last && <Body key={last.id} item={last} />}
    </Dialog>
  );
}

function Body({ item }: { item: ShareItem }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const target: Record<string, string> = { [`${item.kind}Id`]: item.id };
  const key = ['shares', item.id];
  const shares = useQuery({ queryKey: key, queryFn: () => api<Shares>(`/shares?${new URLSearchParams(target)}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['shares'] });
  const add = useMutation({
    mutationFn: (to?: string) => api('/shares', { method: 'POST', json: { ...target, email: to } }),
    onSuccess: async (_, to) => { if (to) setEmail(''); await refresh(); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/shares/${id}`, { method: 'DELETE' }),
    onSuccess: async () => { await refresh(); toast.success(tr('Access removed. The link no longer works.')); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const data = shares.data;
  if (!data) return shares.isError ? <ErrorState inline what="sharing" error={shares.error} retry={() => shares.refetch()} /> : <div className="flex justify-center py-10"><Spinner /></div>;
  return (
    <div className="space-y-6">
      {item.kind === 'project' && (
        <p className="rounded-xl bg-surface px-3.5 py-3 text-sm text-ink-2">{tr('They see every file delivered to this project, now and later, including versions that are not approved yet. The chat, tasks and notes stay private.')}</p>
      )}
      <section>
        <h3 className="text-sm font-semibold">{tr('People with access')}</h3>
        <form onSubmit={(e) => { e.preventDefault(); if (email.trim()) add.mutate(email.trim()); }} className="mt-2 flex gap-2">
          <Input data-autofocus type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr('Add someone by e-mail')} aria-label={tr('Add someone by e-mail')} autoComplete="off" />
          <Button type="submit" loading={add.isPending && !!add.variables} disabled={!email.trim()}>{tr('Add')}</Button>
        </form>
        {data.people.length > 0 && (
          <ul className="mt-3 divide-y divide-line/60">
            {data.people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-600"><UserRound className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.member ?? p.email}</span>
                  <span className="block truncate text-xs text-muted">{p.member ? p.email : tr('Client · no account needed')}</span>
                </span>
                <CopyButton url={p.url} small label={tr('Copy the link for {name}', { name: p.member ?? p.email })} />
                <button type="button" onClick={() => remove.mutate(p.id)} disabled={remove.isPending} aria-label={tr('Remove {name}', { name: p.member ?? p.email })} title={tr('Remove access')}
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-red-600 max-md:size-11"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">
          {data.emailReady ? tr('Each person gets their own link by e-mail. Remove them and only their link stops.') : tr('Each person has their own link: copy it and send it to them. Remove them and only their link stops.')}
        </p>
      </section>

      <section className="border-t border-line/70 pt-5">
        <h3 className="text-sm font-semibold">{tr('General access')}</h3>
        <div className="mt-3 flex items-center gap-3">
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', data.link ? 'bg-teal-50 text-teal-600' : 'bg-surface text-muted')}>{data.link ? <Globe className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{data.link ? tr('Anyone with the link') : tr('Only the people above')}</span>
            <span className="block text-xs text-muted">{data.link ? tr('Anyone who has this link can view and download, without an account.') : tr('Turn this on to get one link that you can send to any client.')}</span>
          </span>
          <button type="button" role="switch" aria-checked={!!data.link} aria-label={tr('Anyone with the link')} disabled={add.isPending || remove.isPending}
            onClick={() => (data.link ? remove.mutate(data.link.id) : add.mutate(undefined))}
            className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60', data.link ? 'bg-teal-500' : 'bg-faint/50')}>
            <span className={cn('absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', data.link && 'translate-x-5')} />
          </button>
        </div>
        {data.link && (
          <div className="mt-3 flex gap-2">
            <Input readOnly value={data.link.url} onFocus={(e) => e.target.select()} aria-label={tr('Link')} className="text-ink-2" />
            <CopyButton url={data.link.url} />
          </div>
        )}
      </section>
    </div>
  );
}

function CopyButton({ url, small, label }: { url: string; small?: boolean; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
      toast.success(tr('Link copied'));
    } catch {
      window.prompt(tr('Copy this link:'), url); // browser refused the clipboard: let people copy it by hand
    }
  }
  const icon = done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />;
  return <Button type="button" variant={small ? 'secondary' : 'primary'} size={small ? 'sm' : 'md'} onClick={copy} aria-label={label} title={tr('Copy link')} className={small ? 'max-md:size-11 max-md:justify-center max-md:p-0' : undefined}>{icon} <span className={small ? 'max-md:hidden' : undefined}>{tr('Copy link')}</span></Button>;
}
