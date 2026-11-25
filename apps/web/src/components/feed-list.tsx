'use client';
import { useEffect, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Clapperboard } from 'lucide-react';
import { api } from '@/lib/api';
import type { Submission } from '@/lib/types';
import { SubmissionCard } from './submission-card';
import { Empty, Spinner } from './ui/misc';

/** Infinite, auto-refreshing list of deliveries. */
export function FeedList({ params, emptyAction }: { params: Record<string, string | undefined>; emptyAction?: React.ReactNode }) {
  const qs = Object.entries(params).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');
  const q = useInfiniteQuery({
    queryKey: ['feed', qs],
    queryFn: ({ pageParam }) => api<{ items: Submission[]; nextCursor: string | null }>(`/submissions?take=10${qs ? `&${qs}` : ''}${pageParam ? `&cursor=${pageParam}` : ''}`),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: 30_000, // live feed
  });
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage(), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [q]);

  if (q.isLoading) return <div className="flex justify-center py-16"><Spinner /></div>;
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (!items.length) return <Empty icon={<Clapperboard />} title="No deliveries yet" text="When someone posts an edit or footage, it shows up here." action={emptyAction} />;
  return (
    <div className="space-y-5">
      {items.map((s) => <SubmissionCard key={s.id} s={s} />)}
      <div ref={sentinel} className="flex justify-center py-4">{q.isFetchingNextPage && <Spinner />}</div>
    </div>
  );
}
