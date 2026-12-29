'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight, CheckCircle2, ChevronLeft, Circle, Clock, Columns2, Download, ExternalLink, Film, FolderOpen, Link2, MessageSquarePlus, MoreHorizontal, Pause, Play, RotateCcw, Send, Trash2,
} from 'lucide-react';
import { RequestChanges } from '@/components/request-changes';
import { toast } from 'sonner';
import { api, assetUrl, friendlyError } from '@/lib/api';
import type { Asset, Comment, SubmissionDetail, Version } from '@/lib/types';
import { dateLabel, duration, timeAgo, typeLabel } from '@/lib/format';
import { cachedDelivery, useApprove, useSendNewVersion, useToReview } from '@/lib/deliveries';
import { useRecordRecent } from '@/lib/recent';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem } from '@/components/ui/menu';
import { DeliveryMedia } from '@/components/delivery-media';
import { Avatar, Badge, Card, Empty, Skeleton, ErrorState } from '@/components/ui/misc';
import { AssetThumb, AssetViewer } from '@/components/asset-tile';
import { canShareFile } from '@/components/share-dialog';
import { Reactions } from '@/components/submission-card';
import { useConfirm } from '@/components/confirm';
import { tr } from '@/lib/i18n';

const tc = (s: number) => duration(s) || '0:00';

export default function DeliveryPage() {
  return (
    <Suspense fallback={<ReviewSkeleton />}>
      <Review />
    </Suspense>
  );
}

function ReviewSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4"><Skeleton className="h-8 w-2/3" /><Skeleton className="aspect-video w-full rounded-3xl" /></div>
      <Skeleton className="h-[520px] rounded-3xl" />
    </div>
  );
}

function Review() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const isAdmin = me.role === 'ADMIN';

  const sub = useQuery({ queryKey: ['delivery', id], queryFn: () => api<SubmissionDetail>(`/submissions/${id}`), placeholderData: () => cachedDelivery(qc, id) });
  const versions = useQuery({ queryKey: ['delivery', id, 'versions'], queryFn: () => api<Version[]>(`/submissions/${id}/versions`) });
  const comments = useQuery({ queryKey: ['comments', id], queryFn: () => api<Comment[]>(`/submissions/${id}/comments`) });

  const [assetId, setAssetId] = useState<string | null>(null);
  const [compareWith, setCompareWith] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Asset | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showResolved, setShowResolved] = useState(true);

  const s = sub.data;
  const videos = useMemo(() => s?.assets.filter((a) => a.kind === 'VIDEO') ?? [], [s]);
  const current = videos.find((v) => v.id === assetId) ?? videos[0] ?? null;
  // No video? Then the first picture is what people came to look at.
  const images = useMemo(() => s?.assets.filter((a) => a.kind === 'IMAGE') ?? [], [s]);
  const picture = current ? null : images.find((a) => a.id === assetId) ?? images[0] ?? null;
  const others = useMemo(() => s?.assets.filter((a) => a.kind !== 'VIDEO' && a.id !== picture?.id) ?? [], [s, picture?.id]);

  // Deep link: /deliveries/<id>?t=12 → jump to 0:12 once the video is ready
  const startAt = params.get('t');
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !startAt) return;
    const seek = () => { v.currentTime = Number(startAt); };
    if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
  }, [startAt, current?.id]);

  const approve = useApprove(s ?? { id, title: '', reviewStatus: 'PENDING', reviewNote: null });
  const newVersion = useSendNewVersion(s);
  const queue = useToReview(isAdmin);
  const next = queue.data?.find((d) => d.id !== id);
  useRecordRecent(me.id, s ? { kind: 'delivery', label: s.title, hint: s.project.name, href: `/deliveries/${id}` } : null);

  if (sub.isLoading) return <ReviewSkeleton />;
  if (!s) return sub.isError ? <ErrorState what="delivery" error={sub.error} retry={() => sub.refetch()} /> : <Empty icon={<Film />} title={tr('Delivery not found')} text="It may have been deleted." action={<Link href="/" className="text-sm font-medium text-teal-600 hover:underline">{tr('Back to the feed')}</Link>} />;

  const decide = () => approve.mutate({ status: s.reviewStatus, note: s.reviewNote });
  const seek = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = t;
    v.pause();
  };
  const assetComments = (comments.data ?? []).filter((c) => !c.assetId || c.assetId === current?.id);
  const markers = assetComments.filter((c) => c.timecodeSec != null && c.assetId === current?.id);
  const visible = assetComments
    .filter((c) => showResolved || !c.resolved)
    .sort((a, b) => (a.timecodeSec ?? Infinity) - (b.timecodeSec ?? Infinity) || +new Date(a.createdAt) - +new Date(b.createdAt));
  const openCount = assetComments.filter((c) => !c.resolved).length;
  const versionList = versions.data ?? [];
  const compareVersion = versionList.find((v) => v.id === compareWith);
  const compareVideo = compareVersion?.assets.find((a) => a.kind === 'VIDEO') ?? null;

  return (
    <>
      <title>{`${s.title} v${s.version} · ${tr('Review')} · CreaNova Hub`}</title>
      <div className="mb-4 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link href={`/projects/${s.project.slug}`} className="inline-flex items-center gap-1 font-medium text-muted hover:text-ink"><ChevronLeft className="h-4 w-4" /> {s.project.name}</Link>
        {s.linkedTasks?.map((task) => (
          <Link key={task.id} href={`/tasks/${task.id}`} className="truncate text-muted hover:text-ink hover:underline">{task.project.key ?? 'TSK'}-{task.number} · {task.title}</Link>
        ))}
      </div>

      <RequestChanges delivery={s} trigger={(requestChanges) => (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="headline text-[26px] leading-tight md:text-[30px]">{s.title}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              <Avatar user={s.author} size={22} /> <Link href={`/u/${s.author.username}`} className="font-medium text-ink hover:underline">{s.author.name}</Link> · {typeLabel[s.type]} · <span title={dateLabel(s.createdAt)}>{timeAgo(s.createdAt)}</span>
              {s.reviewStatus !== 'PENDING' || !isAdmin ? (
                <Badge key={s.reviewStatus} tone={s.reviewStatus === 'APPROVED' ? 'green' : s.reviewStatus === 'CHANGES_REQUESTED' ? 'amber' : 'gray'} className="animate-confirm">
                  {s.reviewStatus === 'APPROVED' ? tr('Approved') : s.reviewStatus === 'CHANGES_REQUESTED' ? tr('Changes requested') : tr('Waiting for review')}
                </Badge>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {versionList.length > 1 ? (
              <Menu align="start" trigger={<Button variant="outline">{tr('Version {n}', { n: s.version })}</Button>}>
                {versionList.map((v) => <MenuItem key={v.id} icon={v.id === s.id ? <CheckCircle2 /> : <Circle className="text-transparent" />} onSelect={() => v.id !== s.id && router.push(`/deliveries/${v.id}`)}>{tr('Version {n}', { n: v.version })}<span className="ml-auto pl-4 text-xs text-muted">{dateLabel(v.createdAt)}</span></MenuItem>)}
                {current && <MenuItem icon={<Columns2 />} onSelect={() => setCompareWith(compareWith ? null : versionList.find((v) => v.id !== s.id)?.id ?? null)}>{compareWith ? tr('Exit compare') : tr('Compare versions')}</MenuItem>}
              </Menu>
            ) : null}
            <Menu trigger={<Button variant="outline" size="icon" aria-label={tr('More')}><MoreHorizontal className="h-4 w-4" /></Button>}>
              {current && <MenuItem icon={<Download />} onSelect={() => window.location.assign(assetUrl.download(current.id))}>{tr('Download video')}</MenuItem>}
              {current?.driveUrl && <MenuItem icon={<ExternalLink />} onSelect={() => window.open(current.driveUrl!, '_blank', 'noopener')}>{tr('Open in Drive')}</MenuItem>}
              {s.externalUrl && <MenuItem icon={<Link2 />} onSelect={() => window.open(s.externalUrl!, '_blank', 'noopener')}>{tr('Open link')}</MenuItem>}
              {s.project.driveFolderUrl && <MenuItem icon={<FolderOpen />} onSelect={() => window.open(s.project.driveFolderUrl!, '_blank', 'noopener')}>{tr('Project Drive folder')}</MenuItem>}
              {isAdmin && s.reviewStatus === 'CHANGES_REQUESTED' && <MenuItem icon={<CheckCircle2 />} onSelect={decide}>{tr('Approve')}</MenuItem>}
              {isAdmin && s.reviewStatus !== 'PENDING' && <MenuItem icon={<RotateCcw />} onSelect={requestChanges}>{s.reviewStatus === 'APPROVED' ? tr('Request changes') : tr('Edit the change request')}</MenuItem>}
              <MenuItem icon={<Film />} onSelect={() => router.push(`/projects/${s.project.slug}`)}>{tr('Go to the project')}</MenuItem>
            </Menu>
            {isAdmin && s.reviewStatus === 'PENDING' && <>
              <Button variant="outline" onClick={requestChanges}>{tr('Request changes')}</Button>
              <Button onClick={decide} disabled={approve.isPending}><CheckCircle2 className="h-4 w-4" /> {tr('Approve')}</Button>
            </>}
            {isAdmin && s.reviewStatus !== 'PENDING' && next && <Button onClick={() => router.push(`/deliveries/${next.id}`)}>{tr('Review the next one')} <ArrowRight className="h-4 w-4" /></Button>}
            {s.author.id === me.id && s.reviewStatus === 'CHANGES_REQUESTED' && <Button loading={newVersion.isPending} onClick={() => newVersion.mutate()}><Send className="h-4 w-4" /> {tr('Send new version')}</Button>}
          </div>
        </div>
      )} />

      {s.reviewStatus === 'CHANGES_REQUESTED' && s.reviewNote && (
        <section className="mb-5 rounded-xl bg-amber-500/10 px-4 py-3 text-ink ring-1 ring-inset ring-amber-500/25">
          <h2 className="text-sm font-semibold">{tr('{name} asked for changes', { name: s.reviewedBy?.name ?? tr('Reviewer') })}</h2>
          <p className="mt-1 whitespace-pre-wrap break-words text-base">{s.reviewNote}</p>
        </section>
      )}

      {compareWith && current && (
        <Compare left={{ label: `v${s.version} ${tr('(this)')}`, asset: current }} right={compareVideo ? { label: `v${compareVersion!.version}`, asset: compareVideo } : null}
          versions={versionList.filter((v) => v.id !== s.id)} compareWith={compareWith} onPick={setCompareWith} />
      )}

      {!compareWith && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            {current ? (
              <Card className="overflow-hidden">
                <DeliveryMedia id={id}><div className="bg-black">
                  <video
                    key={current.id}
                    ref={videoRef}
                    src={assetUrl.content(current.id)}
                    poster={current.thumbnailKey ? assetUrl.thumb(current.id) : undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="mx-auto aspect-video max-h-[64vh] w-full"
                    onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                  />
                </div></DeliveryMedia>
                {/* Review timeline with comment markers */}
                <div className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <button onClick={() => (playing ? videoRef.current?.pause() : videoRef.current?.play())} className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-500 text-white" aria-label={playing ? tr('Pause') : tr('Play')}>
                      {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="ml-0.5 h-4 w-4 fill-white" />}
                    </button>
                    <span className="w-24 text-sm tabular-nums text-muted">{tc(time)} / {tc(dur || current.durationSec || 0)}</span>
                    <div
                      className="relative h-8 flex-1 cursor-pointer"
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        const d = dur || current.durationSec || 0;
                        if (d) seek(((e.clientX - r.left) / r.width) * d);
                      }}
                    >
                      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-surface" />
                      <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-teal-400" style={{ width: `${(dur ? time / dur : 0) * 100}%` }} />
                      {markers.map((c) => {
                        const d = dur || current.durationSec || 1;
                        return (
                          <button
                            key={c.id}
                            onClick={(e) => { e.stopPropagation(); seek(c.timecodeSec!); }}
                            title={`${tc(c.timecodeSec!)} — ${c.author.name}: ${c.body}`}
                            className={cn('absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card transition hover:scale-125', c.resolved ? 'bg-emerald-500' : 'bg-orange-500')}
                            style={{ left: `${Math.min(100, (c.timecodeSec! / d) * 100)}%` }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted">{tr('Click a dot to jump to its note.')}</p>
                </div>
              </Card>
            ) : picture ? (
              <DeliveryMedia id={id}>
                {/* Space is kept for the picture and the small version shows at once, so nothing jumps. */}
                <button type="button" onClick={() => setViewing(picture)} aria-label={tr('Open {name} full screen', { name: picture.name })}
                  className="mx-auto block w-full cursor-zoom-in overflow-hidden rounded-2xl bg-surface bg-cover bg-center"
                  style={{ aspectRatio: `${picture.width ?? 4} / ${picture.height ?? 3}`, maxWidth: `calc(72vh * ${(picture.width ?? 4) / (picture.height ?? 3)})`, backgroundImage: picture.thumbnailKey ? `url("${assetUrl.thumb(picture.id)}")` : undefined }}>
                  <img src={assetUrl.content(picture.id)} alt={picture.name} className="h-full w-full object-contain" />
                </button>
              </DeliveryMedia>
            ) : (
              (!others.length || s.externalUrl) && <Card className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-muted">{s.externalUrl ? <>{tr('This work lives behind a link.')} <Button onClick={() => window.open(s.externalUrl!, '_blank', 'noopener')}><ExternalLink className="h-4 w-4" /> {tr('Open link')}</Button></> : tr('No file here yet. It may still be uploading.')}</Card>
            )}

            {videos.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {videos.map((v) => (
                  <div key={v.id} className={cn('w-40 shrink-0 rounded-2xl p-1 transition', v.id === current?.id ? 'bg-teal-500' : '')}>
                    <AssetThumb asset={v} onClick={() => setAssetId(v.id)} className="aspect-video" />
                  </div>
                ))}
              </div>
            )}

            <Card className="p-4">
              {s.note && <p className="mb-4 whitespace-pre-line text-base leading-relaxed text-ink-2">{s.note}</p>}
              {others.length > 0 && (
                <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {others.map((a) => (
                    <div key={a.id}>
                      <AssetThumb asset={a} onClick={() => (a.kind === 'IMAGE' && picture ? setAssetId(a.id) : setViewing(a))} className="aspect-square" />
                      <p className="mt-1 truncate text-xs text-muted">{a.name}</p>
                    </div>
                  ))}
                </div>
              )}
              <Reactions s={s} />
            </Card>
          </div>

          {/* Notes panel */}
          <Card className="flex max-h-[calc(100svh-120px)] flex-col xl:sticky xl:top-16">
            <div className="flex items-center justify-between border-b border-line/60 px-5 py-4">
              <h2 className="headline text-lg">{tr('Notes')} <span className="text-sm font-medium text-muted">· {tr('{n} open', { n: openCount })}</span></h2>
              {assetComments.some((c) => c.resolved) && <button onClick={() => setShowResolved((v) => !v)} className="text-xs font-medium text-teal-600 hover:underline">{showResolved ? tr('Hide resolved') : tr('Show resolved')}</button>}
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {!visible.length && !comments.isLoading && (
                <div className="px-4 py-10 text-center">
                  <MessageSquarePlus className="mx-auto mb-2 h-7 w-7 text-faint" />
                  <p className="text-sm font-medium">{tr('No notes yet')}</p>
                  <p className="mt-0.5 text-xs text-muted">{current ? tr('Pause the video and write a note — it’s pinned to that exact moment.') : tr('Say what works and what should change.')}</p>
                </div>
              )}
              {visible.map((c) => (
                <NoteRow key={c.id} c={c} submissionId={id} authorId={s.author.id} onSeek={seek} confirm={confirm} />
              ))}
            </div>
            <Composer submissionId={id} asset={current} getTime={() => videoRef.current?.currentTime ?? 0} pause={() => videoRef.current?.pause()} />
          </Card>
        </div>
      )}
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} canShare={canShareFile(me, viewing)} />
    </>
  );
}

function NoteRow({ c, submissionId, authorId, onSeek, confirm }: {
  c: Comment; submissionId: string; authorId: string; onSeek: (t: number) => void; confirm: ReturnType<typeof useConfirm>;
}) {
  const me = useMe();
  const qc = useQueryClient();
  const canResolve = me.role === 'ADMIN' || me.id === c.author.id || me.id === authorId;
  const canDelete = me.role === 'ADMIN' || me.id === c.author.id;
  const refresh = () => qc.invalidateQueries({ queryKey: ['comments', submissionId] });
  const resolve = useMutation({ mutationFn: () => api(`/submissions/${submissionId}/comments/${c.id}`, { method: 'PATCH', json: { resolved: !c.resolved } }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => api(`/submissions/${submissionId}/comments/${c.id}`, { method: 'DELETE' }), onSuccess: refresh });
  return (
    <div className={cn('group rounded-2xl p-3 transition hover:bg-surface/70', c.resolved && 'opacity-60')}>
      <div className="flex items-start gap-2.5">
        <Avatar user={c.author} size={30} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="font-semibold">{c.author.name}</span>
            <span className="text-muted">{timeAgo(c.createdAt)}</span>
            {c.timecodeSec != null && (
              <button onClick={() => onSeek(c.timecodeSec!)} className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-1.5 py-0.5 text-[.75rem] font-semibold tabular-nums text-orange-600 hover:bg-orange-100 dark:text-orange-300">
                <Clock className="h-3 w-3" />{tc(c.timecodeSec)}
              </button>
            )}
          </p>
          <p className={cn('mt-0.5 whitespace-pre-line text-sm', c.resolved && 'line-through')}>{c.body}</p>
        </div>
        <div className="flex shrink-0 gap-0.5">
          {canResolve && (
            <button onClick={() => resolve.mutate()} title={c.resolved ? tr('Reopen') : tr('Mark as done')} className={cn('rounded-full p-1.5', c.resolved ? 'animate-confirm text-emerald-500' : 'text-faint hover:text-emerald-500')}>
              {c.resolved ? <CheckCircle2 className="h-[18px] w-[18px]" /> : <Circle className="h-[18px] w-[18px]" />}
            </button>
          )}
          {canDelete && (
            <button
              onClick={async () => (await confirm({ title: tr('Delete this note?'), confirmLabel: tr('Delete'), danger: true })) && remove.mutate()}
              title={tr('Delete')} className="rounded-full p-1.5 text-faint transition hover:text-red-500 focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Composer({ submissionId, asset, getTime, pause }: { submissionId: string; asset: Asset | null; getTime: () => number; pause: () => void }) {
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [pin, setPin] = useState(true);
  const [at, setAt] = useState(0);
  const add = useMutation({
    mutationFn: () => api(`/submissions/${submissionId}/comments`, {
      method: 'POST',
      json: { body, ...(asset && pin ? { assetId: asset.id, timecodeSec: at } : {}) },
    }),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: ['comments', submissionId] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }} className="border-t border-line/60 p-3">
      {asset && (
        <button type="button" onClick={() => setPin((p) => !p)} className={cn('mb-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition', pin ? 'bg-orange-50 text-orange-600 dark:text-orange-300' : 'bg-surface text-muted')}>
          <Clock className="h-3.5 w-3.5" /> {pin ? tr('Pinned at {time}', { time: tc(at) }) : tr('General note (not pinned)')}
        </button>
      )}
      <div className="flex items-end gap-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onFocus={() => { if (asset) { pause(); setAt(getTime()); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && body.trim()) add.mutate(); }}
          rows={2}
          placeholder={asset ? tr('Pause where you want and write a note…') : tr('Write a note…')}
          className="min-h-[44px] flex-1 resize-none rounded-2xl border border-line bg-card px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
        />
        <button type="submit" disabled={!body.trim() || add.isPending} className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-500 text-white disabled:opacity-40" aria-label={tr('Send note')}>
          <Send className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1.5 text-[.75rem] text-faint">{tr('⌘ + Enter to send')}</p>
    </form>
  );
}

/** Two versions side by side, played and scrubbed together. */
function Compare({ left, right, versions, compareWith, onPick }: {
  left: { label: string; asset: Asset }; right: { label: string; asset: Asset } | null; versions: Version[]; compareWith: string; onPick: (id: string) => void;
}) {
  const a = useRef<HTMLVideoElement>(null);
  const b = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [d, setD] = useState(0);
  const both = (fn: (v: HTMLVideoElement) => void) => [a.current, b.current].forEach((v) => v && fn(v));
  const toggle = () => {
    if (playing) both((v) => v.pause());
    else both((v) => void v.play());
    setPlaying(!playing);
  };
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{tr('Both players are locked together — play, pause and scrub at once.')}</p>
        <select value={compareWith} onChange={(e) => onPick(e.target.value)} className="h-9 rounded-full border border-line bg-card px-3 text-sm" aria-label={tr('Compare with')}>
          {versions.map((v) => <option key={v.id} value={v.id}>Compare with v{v.version}</option>)}
        </select>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[{ ref: a, side: left }, { ref: b, side: right }].map(({ ref, side }, i) => (
          <div key={i}>
            <p className="mb-2 text-sm font-semibold">{side?.label ?? tr('No video in that version')}</p>
            <div className="overflow-hidden rounded-2xl bg-black">
              {side && (
                <video ref={ref} src={assetUrl.content(side.asset.id)} poster={side.asset.thumbnailKey ? assetUrl.thumb(side.asset.id) : undefined} playsInline muted={i === 1} preload="metadata" className="aspect-video w-full"
                  onTimeUpdate={i === 0 ? (e) => setT(e.currentTarget.currentTime) : undefined}
                  onLoadedMetadata={i === 0 ? (e) => setD(e.currentTarget.duration) : undefined}
                  onEnded={() => setPlaying(false)} />
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={toggle} className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-500 text-white" aria-label={playing ? tr('Pause') : tr('Play')}>
          {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="ml-0.5 h-4 w-4 fill-white" />}
        </button>
        <span className="w-24 text-sm tabular-nums text-muted">{tc(t)} / {tc(d)}</span>
        <input type="range" min={0} max={d || 0} step={0.04} value={t} onChange={(e) => { const v = Number(e.target.value); both((el) => { el.currentTime = v; }); setT(v); }} className="flex-1 accent-teal-500" aria-label={tr('Scrub both videos')} />
      </div>
    </Card>
  );
}
