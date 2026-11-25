'use client';
import { useQuery } from '@tanstack/react-query';
import { Activity as ActivityIcon } from 'lucide-react';
import { api } from '@/lib/api';
import type { Activity } from '@/lib/types';
import { AdminOnly } from '@/components/admin-guard';
import { ActivityList } from '@/components/activity-list';
import { Card, PageHeader, Skeleton } from '@/components/ui/misc';

export default function ActivityPage() {
  const q = useQuery({ queryKey: ['stats', 'activity', 'full'], queryFn: () => api<Activity[]>('/stats/activity?take=200'), refetchInterval: 30_000 });
  return (
    <AdminOnly>
      <PageHeader icon={<ActivityIcon />} eyebrow="audit trail" title="Activity log" subtitle="Everything that happens in the hub — uploads, deliveries, folders, sign-ins." />
      <Card className="px-6 py-2">{q.data ? <ActivityList items={q.data} /> : <div className="space-y-3 py-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>}</Card>
    </AdminOnly>
  );
}
