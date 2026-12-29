'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, Clock3, Download, ExternalLink, FolderOpen, Link2, MessageCircle, MoreHorizontal, RotateCcw, Send, SmilePlus, Trash2,
} from 'lucide-react';
import { RequestChanges } from '@/components/request-changes';
import { toast } from 'sonner';
import { api, assetUrl, friendlyError } from '@/lib/api';
import type { Asset, Comment, Reaction, ReviewStatus, Submission } from '@/lib/types';
import { duration, timeAgo, typeLabel } from '@/lib/format';
import { prefetchDelivery, useApprove, useReact, useSendNewVersion } from '@/lib/deliveries';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Avatar, Badge, Card, ErrorState, Skeleton } from './ui/misc';
import { Button } from './ui/button';
import { Disclosure } from './ui/disclosure';
import { Menu, MenuItem, MenuSeparator } from './ui/menu';
import { DeliveryMedia } from './delivery-media';
import { AssetThumb, AssetViewer } from './asset-tile';
import { canShareFile } from './share-dialog';
import { useConfirm } from './confirm';
import { locale, plural, tr } from '@/lib/i18n';

export const EMOJI: Record<Reaction['emoji'], string> = { fire: '🔥', heart: '❤️', clap: '👏', eyes: '👀' };

const review: Record<ReviewStatus, { label: string; tone: 'gray' | 'green' | 'amber'; icon: typeof Clock3 }> = {
  PENDING: { get label() { return tr('Waiting for review'); }, tone: 'gray', icon: Clock3 },
  APPROVED: { get label() { return tr('Approved'); }, tone: 'green', icon: CheckCircle2 },
  CHANGES_REQUESTED: { get label() { return tr('Changes requested'); }, tone: 'amber', icon: RotateCcw },
};

export function SubmissionCard({ s }: { s: Submission }) {
  const me = useMe();
  const qc = useQueryClient();
  const [viewing, setViewing] = useState<Asset | null>(null);
  const [showComments, setShowComments] = useState(false);
  const confirm = useConfirm();
  const isAdmin = me.role === 'ADMIN';
  const canDelete = isAdmin || s.author.id === me.id;

  const media = s.assets.filter((a) => a.kind === 'VIDEO' || a.kind === 'IMAGE');
  const docs = s.assets.filter((a) => a.kind !== 'VIDEO' && a.kind !== 'IMAGE');
  const single = media.length === 1 ? media[0] : null;
  const R = review[s.reviewStatus];

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['feed'] });
    qc.invalidateQueries({ queryKey: ['stats'] });
  };
  const approve = useApprove(s);
  const newVersion = useSendNewVersion(s);
  const decide = () => approve.mutate({ status: s.reviewStatus, note: s.reviewNote });
  const pending = s.reviewStatus === 'PENDING';
  const remove = useMutation({
    mutationFn: () => api(`/submissions/${s.id}`, { method: 'DELETE' }),
    onSuccess: () => { refresh(); toast.success(tr('Delivery deleted')); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const askDelete = async () => (await confirm({ title: tr('Delete this delivery?'), message: plural(s.assets.length, '“{title}” and its {n} file will be removed for everyone. This can’t be undone.', '“{title}” and its {n} files will be removed for everyone. This can’t be undone.', { title: s.title }), confirmLabel: tr('Delete'), danger: true })) && remove.mutate();

  return (
    <RequestChanges delivery={s} trigger={(requestChanges) => (
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 px-4 pt-4 md:px-5" onPointerEnter={() => prefetchDelivery(qc, s.id)}>
          <Link href={`/u/${s.author.username}`} aria-label={s.author.name}><Avatar user={s.author} size={38} /></Link>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold"><Link href={`/u/${s.author.username}`} className="hover:underline">{s.author.name}</Link></p>
            <p className="text-muted sm:truncate">
              <Link href={`/projects/${s.project.slug}`} className="hover:text-ink hover:underline">{s.project.name}</Link> · {typeLabel[s.type]} · <span title={new Date(s.createdAt).toLocaleString(locale())}>{timeAgo(s.createdAt)}</span>
            </p>
          </div>
          <Badge key={s.reviewStatus} tone={R.tone} className={cn('max-sm:hidden', !pending && 'animate-confirm')}><R.icon className="h-3 w-3" />{R.label}</Badge>
          <Menu trigger={<button className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink" aria-label={tr('More')}><MoreHorizontal className="h-5 w-5" /></button>}>
            {single && <MenuItem icon={<Download />} onSelect={() => window.location.assign(assetUrl.download(single.id))}>{tr('Download')}</MenuItem>}
            {s.externalUrl && <MenuItem icon={<Link2 />} onSelect={() => window.open(s.externalUrl!, '_blank', 'noopener')}>{tr('Open link')}</MenuItem>}
            {s.project.driveFolderUrl && <MenuItem icon={<ExternalLink />} onSelect={() => window.open(s.project.driveFolderUrl!, '_blank', 'noopener')}>{tr('Project Drive folder')}</MenuItem>}
            {isAdmin && !pending && s.reviewStatus !== 'APPROVED' && <MenuItem icon={<CheckCircle2 />} onSelect={decide}>{tr('Approve')}</MenuItem>}
            {isAdmin && !pending && <MenuItem icon={<RotateCcw />} onSelect={requestChanges}>{s.reviewStatus === 'APPROVED' ? tr('Request changes') : tr('Edit the change request')}</MenuItem>}
            <MenuItem icon={<MessageCircle />} onSelect={() => setShowComments(true)}>{tr('Comment')}</MenuItem>
            {canDelete && <><MenuSeparator /><MenuItem icon={<Trash2 />} danger onSelect={askDelete}>{tr('Delete delivery')}</MenuItem></>}
          </Menu>
        </div>

        <div className="px-4 pb-4 pt-3 md:px-5">
          {/* on a phone the status gets its own line, so the author and project stay readable */}
          <Badge key={s.reviewStatus} tone={R.tone} className={cn('mb-2 sm:hidden', !pending && 'animate-confirm')}><R.icon className="h-3 w-3" />{R.label}</Badge>
          <h3 className="headline text-lg">
            <Link href={`/deliveries/${s.id}`} prefetch onPointerEnter={() => prefetchDelivery(qc, s.id)} className="hover:text-teal-600">{s.title}</Link>{s.version > 1 && <span className="ml-1.5 text-sm font-normal text-muted">v{s.version}</span>}
          </h3>
          {s.note && <p className="mt-1 whitespace-pre-line text-base leading-relaxed text-ink-2">{s.note}</p>}
          {s.reviewNote && !pending && (
            <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-ink-2 ring-1 ring-inset ring-amber-500/25">
              <b>{s.reviewedBy?.name ?? tr('Reviewer')}</b> · {s.reviewNote}
            </p>
          )}
        </div>

        <DeliveryMedia id={s.id}>
          <div>
            {single?.kind === 'VIDEO' && single.status === 'READY' ? (
              <div className="bg-black">
                <video src={assetUrl.content(single.id)} controls preload="none" playsInline className="mx-auto aspect-video max-h-[540px] w-full"
                  poster={single.thumbnailKey ? assetUrl.thumb(single.id) : undefined} />
              </div>
            ) : single ? (
              <div className="px-4 md:px-5"><AssetThumb asset={single} onClick={() => setViewing(single)} className="aspect-video" /></div>
            ) : media.length > 1 ? (
              <div className={cn('grid gap-1.5 px-4 md:px-5', media.length === 2 ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3')}>
                {media.slice(0, 6).map((a, i) => (
                  <div key={a.id} className="relative">
                    <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-video" />
                    {i === 5 && media.length > 6 && (
                      <Link href={`/deliveries/${s.id}`} className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-2xl font-semibold text-white">+{media.length - 6}</Link>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </DeliveryMedia>

        {docs.length > 0 && (
          <ul className="mt-3 space-y-1.5 px-4 md:px-5">
            {docs.map((d) => (
              <li key={d.id}>
                <button onClick={() => setViewing(d)} className="flex w-full items-center gap-3 rounded-xl bg-surface px-3 py-2.5 text-left text-sm transition-colors hover:bg-hover">
                  <FolderOpen className="h-4 w-4 text-teal-600" /><span className="min-w-0 flex-1 truncate">{d.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* One bar: say something on the left, the one decision on the right. */}
        <div className="flex min-h-[60px] flex-wrap items-center gap-1.5 px-3 py-2.5 md:px-4">
          <Button variant="ghost" onClick={() => setShowComments((v) => !v)} aria-expanded={showComments} aria-label={tr('Comments')}>
            <MessageCircle className="h-[18px] w-[18px]" />{s._count.comments > 0 ? <span className="tabular-nums">{s._count.comments}</span> : tr('Comment')}
          </Button>
          <Reactions s={s} />
          <span className="ml-auto flex gap-2">
            {isAdmin && pending && <>
              <Button variant="ghost" onClick={requestChanges}>{tr('Request changes')}</Button>
              <Button onClick={decide} disabled={approve.isPending}><CheckCircle2 className="h-4 w-4" />{tr('Approve')}</Button>
            </>}
            {s.author.id === me.id && s.reviewStatus === 'CHANGES_REQUESTED' && <Button loading={newVersion.isPending} onClick={() => newVersion.mutate()}><Send className="h-4 w-4" />{tr('Send new version')}</Button>}
          </span>
        </div>
        <Disclosure open={showComments}>{showComments && <Comments submissionId={s.id} />}</Disclosure>
        <AssetViewer asset={viewing} onClose={() => setViewing(null)} canShare={canShareFile(me, viewing)} />
      </Card>
    )} />
  );
}

/** The reactions people used, plus one button to add yours. */
export function Reactions({ s }: { s: Submission }) {
  const me = useMe();
  const react = useReact(s.id);
  const all = Object.keys(EMOJI) as Reaction['emoji'][];
  const used = all.map((e) => ({ e, n: (s.reactions ?? []).filter((r) => r.emoji === e).length, mine: (s.reactions ?? []).some((r) => r.emoji === e && r.userId === me.id) })).filter((r) => r.n);
  return (
    <div className="flex items-center gap-1">
      {used.map(({ e, n, mine }) => (
        <button key={e} onClick={() => react.mutate(e)} aria-pressed={mine} aria-label={`${EMOJI[e]} ${n}`}
          className={cn('inline-flex h-9 items-center gap-1 rounded-lg border px-2 text-sm transition-[transform,background-color] duration-100 active:scale-95', mine ? 'border-teal-500/40 bg-teal-50 text-teal-700' : 'border-line bg-card text-muted hover:bg-hover')}>
          <span key={String(mine)} className="animate-confirm text-base leading-none">{EMOJI[e]}</span><span className="text-xs font-semibold tabular-nums">{n}</span>
        </button>
      ))}
      <Menu align="start" className="flex min-w-0 gap-0.5 p-1" trigger={<button className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink" aria-label={tr('Add a reaction')}><SmilePlus className="h-[18px] w-[18px]" /></button>}>
        {all.map((e) => <MenuItem key={e} onSelect={() => react.mutate(e)}><span className="text-xl leading-none">{EMOJI[e]}</span></MenuItem>)}
      </Menu>
    </div>
  );
}

function Comments({ submissionId }: { submissionId: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const list = useQuery({ queryKey: ['comments', submissionId], queryFn: () => api<Comment[]>(`/submissions/${submissionId}/comments`) });
  const add = useMutation({
    mutationFn: () => api(`/submissions/${submissionId}/comments`, { method: 'POST', json: { body } }),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['comments', submissionId] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <div className="space-y-3 border-t border-line/60 bg-surface/50 px-4 py-4 md:px-5">
      {list.isLoading && <Skeleton className="h-10" />}
      {list.isError && !list.data && <ErrorState inline what="comments" error={list.error} retry={() => list.refetch()} />}
      {list.data?.map((c) => (
        <div key={c.id} className="flex gap-2.5">
          <Avatar user={c.author} size={30} />
          <div className="rounded-2xl bg-card px-3.5 py-2 shadow-card">
            <p className="text-sm font-semibold">{c.author.name} <span className="font-normal text-muted">· {timeAgo(c.createdAt)}</span>
              {c.timecodeSec != null && <Link href={`/deliveries/${submissionId}?t=${Math.floor(c.timecodeSec)}`} className="ml-1.5 rounded-md bg-teal-50 px-1.5 py-0.5 text-[.75rem] font-semibold tabular-nums text-teal-700">{duration(c.timecodeSec) || '0:00'}</Link>}
            </p>
            <p className="whitespace-pre-line text-sm">{c.body}</p>
          </div>
        </div>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }} className="flex items-center gap-2.5">
        <Avatar user={me} size={30} />
        <input autoFocus value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr('Write a comment…')} className="h-10 flex-1 rounded-full border border-line bg-card px-4 text-sm focus:border-teal-500 focus:outline-none" />
        <button type="submit" disabled={!body.trim() || add.isPending} className="rounded-full bg-teal-500 p-2.5 text-white disabled:opacity-40" aria-label={tr('Send')}><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}
