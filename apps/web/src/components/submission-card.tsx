'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, Clapperboard, Clock3, ExternalLink, FolderOpen, Link2, MessageCircle, MoreHorizontal, RotateCcw, Send, Trash2,
} from 'lucide-react';
import { RequestChanges } from '@/components/request-changes';
import { toast } from 'sonner';
import { api, assetUrl, friendlyError } from '@/lib/api';
import type { Asset, Comment, Reaction, ReviewStatus, Submission } from '@/lib/types';
import { brandLabel, duration, timeAgo, typeLabel } from '@/lib/format';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Avatar, Badge, Card } from './ui/misc';
import { Menu, MenuItem } from './ui/menu';
import { AssetThumb, AssetViewer } from './asset-tile';
import { useConfirm } from './confirm';
import { locale, plural, tr } from '@/lib/i18n';

export const EMOJI: Record<Reaction['emoji'], string> = { fire: '🔥', heart: '❤️', clap: '👏', eyes: '👀' };

const review: Record<ReviewStatus, { label: string; tone: 'gray' | 'green' | 'orange'; icon: typeof Clock3 }> = {
  PENDING: { get label() { return tr('Waiting for review'); }, tone: 'gray', icon: Clock3 },
  APPROVED: { get label() { return tr('Approved'); }, tone: 'green', icon: CheckCircle2 },
  CHANGES_REQUESTED: { get label() { return tr('Changes requested'); }, tone: 'orange', icon: RotateCcw },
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
  const setReview = useMutation({
    mutationFn: (status: ReviewStatus) => api(`/submissions/${s.id}/review`, { method: 'PATCH', json: { status } }),
    onSuccess: () => { refresh(); toast.success(tr('Review saved')); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const remove = useMutation({
    mutationFn: () => api(`/submissions/${s.id}`, { method: 'DELETE' }),
    onSuccess: () => { refresh(); toast.success(tr('Delivery deleted')); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <Card className="animate-fade-up overflow-hidden">
      {/* Header */}
      <div className="flex items-start gap-3 px-5 pt-5">
        <Link href={`/u/${s.author.username}`}><Avatar user={s.author} size={42} /></Link>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug">
            <Link href={`/u/${s.author.username}`} className="font-semibold hover:underline">{s.author.name}</Link>
            <span className="text-muted"> {tr('delivered to')} </span>
            <Link href={`/projects/${s.project.slug}`} className="font-semibold text-teal-700 hover:underline">{s.project.name}</Link>
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
            <span title={new Date(s.createdAt).toLocaleString(locale())}>{timeAgo(s.createdAt)}</span>·
            <span>{brandLabel(s.project.brand)}</span>·
            <span>{typeLabel[s.type]}</span>
          </p>
        </div>
        <Badge tone={R.tone}><R.icon className="h-3 w-3" />{R.label}</Badge>
        {canDelete && (
          <Menu trigger={<button className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label={tr('More')}><MoreHorizontal className="h-5 w-5" /></button>}>
            <MenuItem icon={<Trash2 />} danger onSelect={async () => (await confirm({ title: tr('Delete this delivery?'), message: plural(s.assets.length, '“{title}” and its {n} file will be removed for everyone. This can’t be undone.', '“{title}” and its {n} files will be removed for everyone. This can’t be undone.', { title: s.title }), confirmLabel: tr('Delete'), danger: true })) && remove.mutate()}>{tr('Delete delivery')}</MenuItem>
          </Menu>
        )}
      </div>

      {/* Body */}
      <div className="px-5 pb-4 pt-3">
        <h3 className="headline text-lg">
          <Link href={`/deliveries/${s.id}`} className="hover:text-teal-600">{s.title}</Link> {s.version > 1 && <Badge tone="teal" className="ml-1 align-middle">v{s.version}</Badge>}
        </h3>
        {s.note && <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{s.note}</p>}
        {s.reviewNote && s.reviewStatus !== 'PENDING' && (
          <p className="mt-2 rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-600">
            <b>{s.reviewedBy?.name ?? tr('Reviewer')} :</b> {s.reviewNote}
          </p>
        )}
      </div>

      {/* Media */}
      {single?.kind === 'VIDEO' && single.status === 'READY' ? (
        <div className="bg-black">
          <video src={assetUrl.content(single.id)} controls preload="none" playsInline className="mx-auto max-h-[540px] w-full"
            poster={single.thumbnailKey ? assetUrl.thumb(single.id) : undefined} />
        </div>
      ) : single ? (
        <div className="px-5"><AssetThumb asset={single} onClick={() => setViewing(single)} className="aspect-video" /></div>
      ) : media.length > 1 ? (
        <div className={cn('grid gap-1.5 px-5', media.length === 2 ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3')}>
          {media.slice(0, 6).map((a, i) => (
            <div key={a.id} className="relative">
              <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-video" />
              {i === 5 && media.length > 6 && (
                <button onClick={() => setViewing(a)} className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-2xl font-semibold text-white">+{media.length - 6}</button>
              )}
            </div>
          ))}
        </div>
      ) : null}

      {docs.length > 0 && (
        <ul className="mt-3 space-y-1.5 px-5">
          {docs.map((d) => (
            <li key={d.id}>
              <button onClick={() => setViewing(d)} className="flex w-full items-center gap-3 rounded-xl bg-surface px-3 py-2.5 text-left text-sm transition hover:bg-teal-50">
                <FolderOpen className="h-4 w-4 text-teal-600" /><span className="min-w-0 flex-1 truncate">{d.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Actions */}
      <Reactions s={s} />
      <div className="flex flex-wrap items-center gap-1 border-t border-line/60 px-3 py-2">
        <Link href={`/deliveries/${s.id}`} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-teal-600 hover:bg-teal-50">
          <Clapperboard className="h-[18px] w-[18px]" /> {tr('Review')}
        </Link>
        <button onClick={() => setShowComments((v) => !v)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface">
          <MessageCircle className="h-[18px] w-[18px]" /> {s._count.comments ? plural(s._count.comments, '{n} comment', '{n} comments') : tr('Comments')}
        </button>
        {s.externalUrl && (
          <a href={s.externalUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface">
            <Link2 className="h-[18px] w-[18px]" /> {tr('Open link')}
          </a>
        )}
        {s.project.driveFolderUrl && (
          <a href={s.project.driveFolderUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface">
            <ExternalLink className="h-[18px] w-[18px]" /> {tr('Drive folder')}
          </a>
        )}
        {isAdmin && (
          <div className="ml-auto flex gap-1">
            <RequestChanges delivery={s} trigger={(open) => <button onClick={open} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition', s.reviewStatus === 'CHANGES_REQUESTED' ? 'bg-orange-50 text-orange-600' : 'text-ink-2 hover:bg-surface')}>
              <RotateCcw className="h-4 w-4" /> {tr('Changes')}
            </button>} />
            <button onClick={() => setReview.mutate('APPROVED')} className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition', s.reviewStatus === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' : 'text-ink-2 hover:bg-surface')}>
              <CheckCircle2 className="h-4 w-4" /> {tr('Approve')}
            </button>
          </div>
        )}
      </div>
      {showComments && <Comments submissionId={s.id} />}
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
    </Card>
  );
}

export function Reactions({ s }: { s: Submission }) {
  const me = useMe();
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: (emoji: Reaction['emoji']) => api<Reaction[]>(`/submissions/${s.id}/reactions`, { method: 'POST', json: { emoji } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['feed'] }),
  });
  const counts = (Object.keys(EMOJI) as Reaction['emoji'][]).map((e) => ({
    e,
    n: (s.reactions ?? []).filter((r) => r.emoji === e).length,
    mine: (s.reactions ?? []).some((r) => r.emoji === e && r.userId === me.id),
  }));
  return (
    <div className="mt-4 flex flex-wrap gap-1.5 px-5 pb-3">
      {counts.map(({ e, n, mine }) => (
        <button
          key={e}
          onClick={() => toggle.mutate(e)}
          aria-pressed={mine}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm transition active:scale-95',
            mine ? 'border-teal-500/40 bg-teal-50 text-teal-700' : 'border-line bg-card text-muted hover:bg-surface',
            !n && !mine && 'opacity-70 hover:opacity-100',
          )}
        >
          <span className="text-[15px] leading-none">{EMOJI[e]}</span>
          {n > 0 && <span className="text-xs font-semibold tabular-nums">{n}</span>}
        </button>
      ))}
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
  });
  return (
    <div className="space-y-3 border-t border-line/60 bg-surface/50 px-5 py-4">
      {list.data?.map((c) => (
        <div key={c.id} className="flex gap-2.5">
          <Avatar user={c.author} size={30} />
          <div className="rounded-2xl bg-card px-3.5 py-2 shadow-card">
            <p className="text-[13px] font-semibold">{c.author.name} <span className="font-normal text-muted">· {timeAgo(c.createdAt)}</span>
              {c.timecodeSec != null && <Link href={`/deliveries/${submissionId}?t=${Math.floor(c.timecodeSec)}`} className="ml-1.5 rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-teal-700">{duration(c.timecodeSec) || '0:00'}</Link>}
            </p>
            <p className="whitespace-pre-line text-sm">{c.body}</p>
          </div>
        </div>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }} className="flex items-center gap-2.5">
        <Avatar user={me} size={30} />
        <input value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr('Write a comment…')} className="h-10 flex-1 rounded-full border border-line bg-card px-4 text-sm focus:border-teal-500 focus:outline-none" />
        <button type="submit" disabled={!body.trim() || add.isPending} className="rounded-full bg-teal-500 p-2.5 text-white disabled:opacity-40" aria-label={tr('Send')}><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}
