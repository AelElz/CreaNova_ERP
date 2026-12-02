'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { CalendarCheck, Clapperboard, Film, HardDrive, LayoutGrid, ListVideo, MessagesSquare, Settings, Trophy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { Asset, MemberStats, Submission, User } from '@/lib/types';
import { brandLabel, bytes } from '@/lib/format';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { FeedList } from '@/components/feed-list';
import { AssetThumb, AssetViewer } from '@/components/asset-tile';
import { BarChart, dayLabel } from '@/components/bar-chart';
import { Button } from '@/components/ui/button';
import { Avatar, Badge, Card, Empty, GridSkeleton, PageSkeleton, SectionTitle, StatTile, ErrorState } from '@/components/ui/misc';
import { tr } from '@/lib/i18n';

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const me = useMe();
  const [tab, setTab] = useState<'portfolio' | 'deliveries'>('portfolio');
  const user = useQuery({ queryKey: ['users', username], queryFn: () => api<User>(`/users/by-username/${username}`) });
  const stats = useQuery({ queryKey: ['stats', 'member', user.data?.id], queryFn: () => api<MemberStats>(`/stats/member/${user.data!.id}`), enabled: !!user.data });

  if (user.isLoading) return <PageSkeleton />;
  if (!user.data) return user.isError ? <ErrorState what={'member'} error={user.error} retry={() => user.refetch()} /> : <Empty icon={<LayoutGrid />} title={tr('Member not found')} text="Check the username, or find them on the Team page." action={<Link href="/team" className="text-sm font-medium text-teal-600 hover:underline">{tr('Open Team')}</Link>} />;
  const u = user.data;
  const isMe = u.id === me.id;
  const isAdmin = me.role === 'ADMIN';

  return (
    <>
      <title>{`${u.name} · Portfolio · CreaNova Hub`}</title>
      <div className="relative mb-16">
        <div className="brand-gradient relative h-40 overflow-hidden rounded-3xl md:h-48">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <p className="eyebrow absolute bottom-4 right-6 text-lg text-white/80">{brandLabel(u.brand).toLowerCase()} portfolio</p>
        </div>
        <div className="absolute -bottom-12 left-6 md:left-10">
          <Avatar user={u} size={112} className="ring-4 shadow-lg" />
        </div>
      </div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="headline text-[34px] leading-tight">{u.name}</h1>
          <p className="text-[15px] text-muted">@{u.username} · {u.jobTitle ?? tr('Team member')}</p>
          <div className="mt-2 flex gap-1.5"><Badge tone="teal">{brandLabel(u.brand)}</Badge>{u.role === 'ADMIN' && <Badge tone="orange">{tr('Admin')}</Badge>}</div>
          {u.bio && <p className="mt-3 max-w-xl text-[15px] text-ink-2">{u.bio}</p>}
        </div>
        <div className="flex gap-2">
          {!isMe && <MessageButton userId={u.id} />}
          {(isMe || isAdmin) && (
            <Link href={isMe ? '/library' : `/library?owner=${u.id}`}><Button variant="outline"><HardDrive className="h-4 w-4" /> {isMe ? tr('My library') : tr('Open library')}</Button></Link>
          )}
          {isMe && <Link href="/settings"><Button variant="secondary"><Settings className="h-4 w-4" /> {tr('Edit profile')}</Button></Link>}
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile icon={<CalendarCheck />} label={tr('Deliveries today')} value={stats.data?.today ?? '–'} accent />
        <StatTile icon={<Clapperboard />} label={tr('This week')} value={stats.data?.week ?? '–'} />
        <StatTile icon={<Trophy />} label={tr('All-time deliveries')} value={stats.data?.total ?? '–'} />
        <StatTile icon={<Film />} label={tr('Videos uploaded')} value={stats.data?.videos_total ?? '–'} hint={stats.data ? tr('{size} stored', { size: bytes(stats.data.bytes_total) }) : undefined} />
      </div>

      {stats.data && (
        <Card className="mb-10 p-6">
          <SectionTitle icon={<CalendarCheck />}>{tr('Last 14 days')}</SectionTitle>
          <BarChart data={stats.data.trend.map((t) => ({ label: dayLabel(t.day), value: t.submissions }))} />
        </Card>
      )}

      <div className="mb-6 inline-flex rounded-full bg-surface p-1">
        {([['portfolio', 'Portfolio', LayoutGrid], ['deliveries', 'Deliveries', ListVideo]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition', tab === k ? 'bg-card text-teal-700 shadow-sm' : 'text-muted')}>
            <I className="h-4 w-4" />{tr(l)}
          </button>
        ))}
      </div>
      {tab === 'portfolio' ? <Portfolio authorId={u.id} /> : <FeedList params={{ authorId: u.id }} />}
    </>
  );
}

function Portfolio({ authorId }: { authorId: string }) {
  const [viewing, setViewing] = useState<Asset | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['feed', 'portfolio', authorId],
    queryFn: ({ pageParam }) => api<{ items: Submission[]; nextCursor: string | null }>(`/submissions?authorId=${authorId}&take=24${pageParam ? `&cursor=${pageParam}` : ''}`),
    initialPageParam: '',
    getNextPageParam: (l) => l.nextCursor ?? undefined,
  });
  if (q.isLoading) return <GridSkeleton count={8} aspect="aspect-[4/5]" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-4" />;
  const tiles = (q.data?.pages.flatMap((p) => p.items) ?? []).flatMap((s) => s.assets.filter((a) => a.kind === 'VIDEO' || a.kind === 'IMAGE').map((a) => ({ a, s })));
  if (q.isError && !q.data) return <ErrorState what={tr('the portfolio')} error={q.error} retry={() => q.refetch()} />;
  if (!tiles.length) return <Empty icon={<LayoutGrid />} title={tr('Portfolio is empty')} text="Delivered videos and photos appear here automatically." />;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {tiles.map(({ a, s }) => (
          <div key={a.id}>
            <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-[4/5]" />
            <p className="mt-1.5 truncate text-[13px] font-medium">{s.title}</p>
            <p className="truncate text-xs text-muted">{s.project.name}</p>
          </div>
        ))}
      </div>
      {q.hasNextPage && <div className="mt-6 flex justify-center"><Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{tr('Load more')}</Button></div>}
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

function MessageButton({ userId }: { userId: string }) {
  const router = useRouter();
  return (
    <Button onClick={async () => { const c = await api<{ id: string }>('/chat/direct', { method: 'POST', json: { userIds: [userId] } }); router.push(`/chat/${c.id}`); }}>
      <MessagesSquare className="h-4 w-4" /> {tr('Message')}
    </Button>
  );
}
