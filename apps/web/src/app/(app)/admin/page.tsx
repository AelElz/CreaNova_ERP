'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity as ActivityIcon, CalendarCheck, Clock3, Film, FolderKanban, HardDrive, LayoutDashboard, Search, UsersRound } from 'lucide-react';
import { api } from '@/lib/api';
import type { Activity, MemberStatRow, Overview } from '@/lib/types';
import { bytes, timeAgo } from '@/lib/format';
import { AdminOnly } from '@/components/admin-guard';
import { ActivityList } from '@/components/activity-list';
import { BarChart, dayLabel } from '@/components/bar-chart';
import { DataTable } from '@/components/data-table';
import { Input } from '@/components/ui/input';
import { Avatar, Card, PageHeader, PageSkeleton, SectionTitle, Skeleton, StatTile } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

export default function AdminDashboard() {
  return <AdminOnly><Dashboard /></AdminOnly>;
}

function Dashboard() {
  const router = useRouter();
  const [filter, setFilter] = useState('');
  const overview = useQuery({ queryKey: ['stats', 'overview'], queryFn: () => api<Overview>('/stats/overview'), refetchInterval: 30_000 });
  const activity = useQuery({ queryKey: ['stats', 'activity'], queryFn: () => api<Activity[]>('/stats/activity?take=12'), refetchInterval: 30_000 });

  const columns = useMemo<ColumnDef<MemberStatRow, any>[]>(() => [
    { accessorKey: 'name', header: 'Member', cell: ({ row }) => (
      <span className="flex items-center gap-2.5"><Avatar user={row.original} size={30} /><span><span className="block font-semibold">{row.original.name}</span><span className="block text-xs text-muted">{row.original.jobTitle ?? '@' + row.original.username}</span></span></span>
    ) },
    { accessorKey: 'submissions_today', header: 'Deliveries today', cell: ({ getValue }) => <Count v={getValue()} accent /> },
    { accessorKey: 'videos_today', header: 'Videos today', cell: ({ getValue }) => <Count v={getValue()} /> },
    { accessorKey: 'files_today', header: 'Files today', cell: ({ getValue }) => <Count v={getValue()} /> },
    { accessorKey: 'bytes_today', header: 'Data today', cell: ({ getValue }) => <span className="tabular-nums text-muted">{bytes(getValue())}</span> },
    { accessorKey: 'submissions_week', header: '7 days', cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { accessorKey: 'submissions_total', header: 'Total', cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { accessorKey: 'last_delivery', header: 'Last delivery', cell: ({ getValue }) => <span className="text-muted">{getValue() ? timeAgo(getValue()) : 'Never'}</span> },
    { id: 'lib', header: '', enableSorting: false, cell: ({ row }) => (
      <Link onClick={(e) => e.stopPropagation()} href={`/library?owner=${row.original.id}`} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50"><HardDrive className="h-3.5 w-3.5" /> Files</Link>
    ) },
  ], []);

  if (overview.isLoading || !overview.data) return <PageSkeleton />;
  const o = overview.data;

  return (
    <>
      <PageHeader icon={<LayoutDashboard />} eyebrow="(04) studio pulse" title="Studio dashboard" subtitle={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ' — who pushed what today.'} />
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile icon={<CalendarCheck />} label="Deliveries today" value={o.today.submissions} accent />
        <StatTile icon={<Film />} label="Videos uploaded today" value={o.today.videos} />
        <StatTile icon={<UsersRound />} label="Active members today" value={`${o.today.activeMembers}/${o.today.members}`} />
        <StatTile icon={<Clock3 />} label="Waiting for review" value={o.pendingReview} hint={<Link href="/" className="text-teal-600 hover:underline">Open the feed</Link>} />
      </div>

      <div className="mb-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-6">
          <SectionTitle icon={<CalendarCheck />} action={<span className="flex items-center gap-3 text-xs text-muted"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-teal-400" />Deliveries</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-orange-500" />Today</span></span>}>Last 14 days</SectionTitle>
          <BarChart data={o.trend.map((t) => ({ label: dayLabel(t.day), value: t.submissions }))} height={180} />
        </Card>
        <Card className="grid grid-cols-2 gap-4 p-6">
          <Mini icon={<FolderKanban />} label="Open projects" value={o.projectsActive} />
          <Mini icon={<HardDrive />} label="Files stored" value={o.totalFiles} />
          <Mini icon={<Film />} label="Videos (14 days)" value={o.trend.reduce((s, t) => s + t.videos, 0)} />
          <Mini icon={<HardDrive />} label="Storage used" value={bytes(o.storageBytes)} />
        </Card>
      </div>

      <SectionTitle icon={<UsersRound />} action={
        <div className="relative w-56"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" /><Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter members" className="h-9 pl-9 text-sm" /></div>
      }>Today, per member</SectionTitle>
      <DataTable data={o.members} columns={columns} filter={filter} onRowClick={(m) => router.push(`/u/${m.username}`)}
        mobileCard={(m) => (
          <div>
            <div className="flex items-center gap-3">
              <Avatar user={m} size={36} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{m.name}</p><p className="truncate text-xs text-muted">{m.jobTitle ?? '@' + m.username}</p></div>
              <span className="text-xs text-muted">{m.last_delivery ? timeAgo(m.last_delivery) : 'No delivery'}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-orange-50 py-2"><div className="headline text-lg tabular-nums text-orange-600 dark:text-orange-300">{m.submissions_today}</div><div className="text-[11px] text-muted">deliveries today</div></div>
              <div className="rounded-xl bg-teal-50 py-2"><div className="headline text-lg tabular-nums text-teal-700">{m.videos_today}</div><div className="text-[11px] text-muted">videos today</div></div>
              <div className="rounded-xl bg-surface py-2"><div className="headline text-lg tabular-nums">{m.submissions_week}</div><div className="text-[11px] text-muted">this week</div></div>
            </div>
          </div>
        )} />

      <Card className="mt-8 p-6">
        <SectionTitle icon={<ActivityIcon />} action={<Link href="/admin/activity" className="text-sm font-medium text-teal-600 hover:underline">Full log</Link>}>Latest activity</SectionTitle>
        {activity.data ? <ActivityList items={activity.data} /> : <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
      </Card>
    </>
  );
}

function Count({ v, accent }: { v: number; accent?: boolean }) {
  return <span className={cn('inline-flex min-w-8 justify-center rounded-full px-2 py-0.5 text-sm font-semibold tabular-nums', v ? (accent ? 'bg-orange-50 text-orange-600' : 'bg-teal-50 text-teal-700') : 'text-faint')}>{v}</span>;
}
function Mini({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-teal-500 [&>svg]:h-4 [&>svg]:w-4">{icon}</div>
      <div className="headline text-2xl tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
