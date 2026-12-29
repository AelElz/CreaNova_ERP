'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarCheck, Clapperboard, Film, HardDrive, LayoutGrid, ListVideo, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import styles from './profile.module.css';
import { api, friendlyError } from '@/lib/api';
import type { Asset, MemberStats, User } from '@/lib/types';
import { brandLabel, bytes } from '@/lib/format';
import { useMe } from '@/lib/session';
import { useUploads } from '@/lib/uploads';
import { cn } from '@/lib/utils';
import { FeedList } from '@/components/feed-list';
import { AssetThumb, AssetViewer } from '@/components/asset-tile';
import { canShareFile } from '@/components/share-dialog';
import { BarChart, dayLabel } from '@/components/bar-chart';
import { Button } from '@/components/ui/button';
import { Avatar, Badge, Card, Empty, GridSkeleton, PageSkeleton, SectionTitle, ErrorState } from '@/components/ui/misc';
import { tr } from '@/lib/i18n';

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const me = useMe();
  const [tab, setTab] = useState<'portfolio' | 'deliveries'>('portfolio');
  const user = useQuery({ queryKey: ['users', 'by-username', username], queryFn: () => api<User>(`/users/by-username/${username}`) });
  const stats = useQuery({ queryKey: ['stats', 'member', user.data?.id], queryFn: () => api<MemberStats>(`/stats/member/${user.data!.id}`), enabled: !!user.data });

  if (user.isLoading) return <PageSkeleton />;
  if (!user.data) return user.isError ? <ErrorState what={'member'} error={user.error} retry={() => user.refetch()} /> : <Empty icon={<LayoutGrid />} title={tr('Member not found')} text="Check the username, or find them on the Team page." action={<Link href="/team" className="text-sm font-medium text-teal-600 hover:underline">{tr('Open Team')}</Link>} />;
  const u = user.data;
  const isMe = u.id === me.id;
  const isAdmin = me.role === 'ADMIN';

  return (
    <>
      <title>{`${u.name} · Portfolio · CreaNova Hub`}</title>
      <div className={styles.layout}>
        <section aria-labelledby="member-name" className={styles.card}>
          <div className={styles.cover} aria-hidden="true" />
          <div className={styles.identity}>
            <Avatar user={u} size={76} className="ring-4 ring-card" />
            <div className="mt-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 id="member-name" className="break-words text-[1.4rem] font-semibold leading-tight tracking-tight">{u.name}</h1>
                <p className="mt-1 break-all text-sm text-muted">@{u.username}</p>
              </div>
              {(isMe || isAdmin) && <Link href={isMe ? '/library' : `/library?owner=${u.id}`}
                aria-label={isMe ? tr('My files') : tr('Open library')} title={isMe ? tr('My files') : tr('Open library')}
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line hover:bg-hover"><HardDrive size={17} /></Link>}
            </div>
            <p className="mt-3 break-words text-sm text-ink-2">{u.jobTitle ?? tr('Team member')} · {brandLabel(u.brand)}</p>
            {u.role === 'ADMIN' && <div className="mt-1"><Badge tone="teal">{tr('Admin')}</Badge></div>}
            {u.bio && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{u.bio}</p>}
          </div>
          <dl className={styles.metrics}>
            {([
              [Clapperboard, tr('Deliveries'), stats.data?.total],
              [CalendarCheck, tr('This week'), stats.data?.week],
              [Film, tr('Videos uploaded'), stats.data?.videos_total],
            ] as const).map(([Icon, label, value]) => (
              <div key={label} className="flex min-w-0 flex-col">
                <dt className="mt-1 text-xs leading-snug text-muted">{label}</dt>
                <dd className="order-first flex items-center justify-center gap-1.5 text-xl font-semibold tabular-nums"><Icon size={16} aria-hidden="true" />{value ?? '–'}</dd>
              </div>
            ))}
          </dl>
          {isMe ? <Link href="/settings" className={styles.action}><ArrowRight aria-hidden="true" />{tr('Edit profile')}</Link> : <MessageButton userId={u.id} />}
        </section>

        <div className="min-w-0">
          {stats.data && (
            <Card className="mb-7 p-4 md:p-6">
              <SectionTitle icon={<CalendarCheck />}>{tr('Last 14 days')}</SectionTitle>
              <BarChart data={stats.data.trend.map((t) => ({ label: dayLabel(t.day), value: t.submissions }))} />
              <p className="mt-4 border-t border-line pt-3 text-xs text-muted">{tr('Deliveries today')} · {stats.data.today} · {tr('{size} stored', { size: bytes(stats.data.bytes_total) })}</p>
            </Card>
          )}

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full bg-surface p-1">
            {([['portfolio', 'Portfolio', LayoutGrid], ['deliveries', 'Deliveries', ListVideo]] as const).map(([k, l, I]) => (
              <button key={k} onClick={() => setTab(k)} className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition', tab === k ? 'bg-card text-teal-700 shadow-sm' : 'text-muted')}>
                <I className="h-4 w-4" />{tr(l)}
              </button>
            ))}
            </div>
            {isMe && tab === 'portfolio' && <PortfolioUpload />}
          </div>
          {tab === 'portfolio' ? <Portfolio authorId={u.id} /> : <FeedList params={{ authorId: u.id }} />}
        </div>
      </div>
    </>
  );
}

function PortfolioUpload() {
  const picker = useRef<HTMLInputElement>(null);
  const { enqueue } = useUploads();

  function upload(files: File[]) {
    const media = files.filter(file => {
      const generic = !file.type || file.type === 'application/octet-stream';
      const supported = generic
        ? /\.(mov|mp4|mxf|avi|mkv|m4v|braw|r3d|jpg|jpeg|png|heic|webp|gif|tiff?|arw|cr3|nef|dng)$/i.test(file.name)
        : /^(image|video)\//.test(file.type) && !/svg|xml/i.test(file.type);
      return supported && file.size > 0;
    });
    if (media.length !== files.length) toast.error(tr('Only non-empty photos and videos can be added.'));
    if (media.length) enqueue(media, { origin: 'portfolio', label: tr('Portfolio') });
  }

  return (
    <>
      <Button onClick={() => picker.current?.click()}><Upload size={16} />{tr('Upload photos or videos')}</Button>
      <input ref={picker} type="file" hidden multiple accept="image/*,video/*,.heic,.mov,.mxf,.braw,.r3d,.arw,.cr3,.nef,.dng"
        onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          upload(files);
        }} />
    </>
  );
}

type PortfolioAsset = Asset & { submission: { title: string; project: { name: string } } | null };

function Portfolio({ authorId }: { authorId: string }) {
  const me = useMe();
  const [viewing, setViewing] = useState<Asset | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['feed', 'portfolio', authorId],
    queryFn: ({ pageParam }) => api<{ items: PortfolioAsset[]; nextCursor: string | null }>(`/users/${authorId}/portfolio${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: '',
    getNextPageParam: (l) => l.nextCursor ?? undefined,
  });
  if (q.isLoading) return <GridSkeleton count={8} aspect="aspect-[4/5]" className="grid-cols-2 md:grid-cols-3" />;
  const tiles = q.data?.pages.flatMap(page => page.items) ?? [];
  if (q.isError && !q.data) return <ErrorState what={tr('the portfolio')} error={q.error} retry={() => q.refetch()} />;
  if (!tiles.length) return <Empty icon={<LayoutGrid />} title={tr('Portfolio is empty')} text={tr('Portfolio uploads and delivered media appear here.')} />;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {tiles.map((a) => (
          <div key={a.id}>
            <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-[4/5]" />
            <p className="mt-1.5 truncate text-sm font-medium">{a.submission?.title ?? a.name}</p>
            {a.submission && <p className="truncate text-xs text-muted">{a.submission.project.name}</p>}
          </div>
        ))}
      </div>
      {q.hasNextPage && <div className="mt-6 flex justify-center"><Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{tr('Load more')}</Button></div>}
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} canShare={canShareFile(me, viewing)} />
    </>
  );
}

function MessageButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function openChat() {
    setPending(true);
    try {
      const conversation = await api<{ id: string }>('/chat/direct', { method: 'POST', json: { userIds: [userId] } });
      router.push(`/chat/${conversation.id}`);
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" className={styles.action} disabled={pending} aria-busy={pending} onClick={openChat}>
      <ArrowRight aria-hidden="true" />{tr('Message')}
    </button>
  );
}
