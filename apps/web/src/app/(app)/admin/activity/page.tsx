'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity as ActivityIcon } from 'lucide-react';
import { api } from '@/lib/api';
import type { Activity } from '@/lib/types';
import { AdminOnly } from '@/components/admin-guard';
import { ActivityList } from '@/components/activity-list';
import { Card, PageHeader, Skeleton } from '@/components/ui/misc';
import { tr } from '@/lib/i18n';

export default function ActivityPage() {
  return <AdminOnly><ActivityLog /></AdminOnly>;
}

function ActivityLog() {
  const [member, setMember] = useState('');
  const q = useQuery({ queryKey: ['stats', 'activity', 'full'], queryFn: () => api<Activity[]>('/stats/activity?take=200'), refetchInterval: 30_000 });
  const people = new Map(q.data?.map((a) => [a.user.id, a.user.name]));
  const items = q.data?.filter((a) => !member || a.user.id === member);
  return (
    <>
      <PageHeader icon={<ActivityIcon />} title={tr('Activity log')} subtitle={tr('The latest 200 studio events.')} />
      <label className="mb-4 flex items-center gap-3 text-sm font-medium">{tr('Member')}
        <select className="max-w-full rounded-lg border border-line bg-card px-3 py-2" value={member} onChange={(e) => setMember(e.target.value)}>
          <option value="">{tr('Everyone')}</option>
          {Array.from(people, ([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <Card className="px-6 py-2">{items ? <ActivityList items={items} /> : q.isError ? <button onClick={() => q.refetch()} className="py-4 text-teal-700">{tr('Couldn’t load activity. Try again')}</button> : <div className="space-y-3 py-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>}</Card>
    </>
  );
}
