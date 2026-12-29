'use client';
import { useEffect, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Clapperboard } from 'lucide-react';
import { api } from '@/lib/api';
import type { Submission } from '@/lib/types';
import { SubmissionCard } from './submission-card';
import { Empty, ErrorState, FeedSkeleton, Spinner } from './ui/misc';
import { tr } from '@/lib/i18n';

/** Infinite, auto-refreshing list of deliveries. */
export function FeedList({ params, emptyAction }: { params: Record<string, string | undefined>; emptyAction?: React.ReactNode }) {
  const qs = Object.entries(params).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');
  const q = useInfiniteQuery({
    queryKey: ['feed', qs],
    queryFn: ({ pageParam }) => api<{ items: Submission[]; nextCursor: string | null }>(`/submissions?take=10${qs ? `&${qs}` : ''}${pageParam ? `&cursor=${pageParam}` : ''}`),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: 120_000, // safety net — live updates arrive over Server-Sent Events
  });
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage(), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [q]);

  if (q.isLoading) return <FeedSkeleton />;
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (q.isError && !items.length) return <ErrorState what="deliveries" error={q.error} retry={() => q.refetch()} homeLink={false} />;
  if (!items.length && params.review === 'PENDING') return <Empty icon={<Clapperboard />} title={tr('Review queue is clear')} text={tr('New deliveries appear here when they need a review.')} />;
  if (!items.length) return <Empty icon={<Clapperboard />} title={tr('No deliveries yet')} text={tr('When someone posts an edit or footage, it shows up here.')} action={emptyAction} />;
  return (
    <div className="stagger scroll-soft space-y-5">
      {items.map((s) => <SubmissionCard key={s.id} s={s} />)}
      <div ref={sentinel} className="flex justify-center py-4">{q.isFetchingNextPage && <Spinner />}</div>
    </div>
  );
}
