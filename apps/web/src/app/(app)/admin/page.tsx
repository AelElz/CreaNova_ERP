'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRight, Activity as ActivityIcon, CalendarCheck, Film, HardDrive, Search, UsersRound } from 'lucide-react';
import { api } from '@/lib/api';
import type { Activity, MemberStatRow, Overview } from '@/lib/types';
import { bytes, timeAgo } from '@/lib/format';
import { AdminOnly } from '@/components/admin-guard';
import { ActivityList } from '@/components/activity-list';
import { BarChart, dayLabel } from '@/components/bar-chart';
import { DataTable } from '@/components/data-table';
import { Input } from '@/components/ui/input';
import { Avatar, Card, PageSkeleton, SectionTitle, Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { locale, tr } from '@/lib/i18n';

export default function AdminDashboard() {
  return <AdminOnly><Dashboard /></AdminOnly>;
}

function Dashboard() {
  const router = useRouter();
  const [filter, setFilter] = useState('');
  const overview = useQuery({ queryKey: ['stats', 'overview'], queryFn: () => api<Overview>('/stats/overview'), refetchInterval: 30_000 });
  const activity = useQuery({ queryKey: ['stats', 'activity'], queryFn: () => api<Activity[]>('/stats/activity?take=12'), refetchInterval: 30_000 });

  const columns = useMemo<ColumnDef<MemberStatRow, any>[]>(() => [
    { accessorKey: 'name', header: tr('Member'), cell: ({ row }) => (
      <span className="flex items-center gap-2.5"><Avatar user={row.original} size={30} /><span><span className="block font-semibold">{row.original.name}</span><span className="block text-xs text-muted">{row.original.jobTitle ?? '@' + row.original.username}</span></span></span>
    ) },
    { accessorKey: 'submissions_today', header: tr('Deliveries today'), cell: ({ getValue }) => <Count v={getValue()} accent /> },
    { accessorKey: 'videos_today', header: tr('Videos today'), cell: ({ getValue }) => <Count v={getValue()} /> },
    { accessorKey: 'files_today', header: tr('Files today'), cell: ({ getValue }) => <Count v={getValue()} /> },
    { accessorKey: 'bytes_today', header: tr('Data today'), cell: ({ getValue }) => <span className="tabular-nums text-muted">{bytes(getValue())}</span> },
    { accessorKey: 'submissions_week', header: tr('7 days'), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { accessorKey: 'submissions_total', header: tr('Total'), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { accessorKey: 'last_delivery', header: tr('Last delivery'), cell: ({ getValue }) => <span className="text-muted">{getValue() ? timeAgo(getValue()) : tr('Never')}</span> },
    { id: 'lib', header: '', enableSorting: false, cell: ({ row }) => (
      <Link onClick={(e) => e.stopPropagation()} href={`/library?owner=${row.original.id}`} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50"><HardDrive className="h-3.5 w-3.5" /> {tr('Files')}</Link>
    ) },
  ], []);

  if (!overview.data) {
    if (overview.isError) return <Retry message={tr('Couldn’t load the studio overview.')} retry={() => overview.refetch()} />;
    return <PageSkeleton />;
  }
  const o = overview.data;

  return (
    <>
      <title>{`${tr('Studio overview')} · CreaNova Hub`}</title>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-sm text-muted">{new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: o.timeZone })}</p>
          <h1 className="headline text-3xl sm:text-4xl">{tr('Studio overview')}</h1>
        </div>
        <Link className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-teal-700 hover:underline" href="/admin/members">{tr('Manage team')} <ArrowRight size={16} /></Link>
      </header>
      {overview.isError && <Retry message={tr('Refresh failed. Showing the last loaded overview.')} retry={() => overview.refetch()} />}
      <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-teal-700 sm:grid-cols-4">
        {[
          [tr('Awaiting review'), o.pendingReview],
          [tr('Deliveries today'), o.today.submissions],
          [tr('Contributors today'), o.today.activeMembers],
          [tr('Open projects'), o.projectsActive],
        ].map(([label, value]) => (
          <div key={label} className="bg-teal-900 px-4 py-5 text-white sm:px-6">
            <dt className="text-xs font-medium text-teal-100 dark:text-white/80 sm:text-sm">{label}</dt>
            <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Queue title={tr('Review queue')} detail={tr('Oldest pending deliveries first')} href="/?review=PENDING" link={tr('All reviews')} empty={tr('All caught up. No deliveries awaiting review.')}
          rows={o.reviews.map((r) => ({ href: `/deliveries/${r.id}`, title: r.title, detail: `${r.project.name} · ${r.author.name}`, label: `v${r.version}` }))} />
        <Queue title={tr('Task deadlines')} detail={tr('Next open tasks by due date')} href="/calendar" link={tr('Calendar')} empty={tr('No open tasks with a deadline.')}
          rows={o.deadlines.map((t) => {
            const today = o.trend.at(-1)?.day.slice(0, 10);
            const due = t.dueDate.slice(0, 10);
            const late = !!today && due < today;
            const date = new Date(t.dueDate).toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
            return { href: `/tasks/${t.id}`, title: t.title, detail: `${t.project.name} · ${t.assignee?.name ?? tr('Unassigned')}`, label: due === today ? tr('Today') : late ? `${tr('Late')} · ${date}` : date, late };
          })} />
      </div>
      <div className="mb-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-6">
          <SectionTitle icon={<CalendarCheck />} action={<span className="flex items-center gap-3 text-xs text-muted"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-teal-400" />{tr('Deliveries')}</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-orange-500" />{tr('Today')}</span></span>}>{tr('Last 14 days')}</SectionTitle>
          <BarChart data={o.trend.map((t) => ({ label: dayLabel(t.day), value: t.submissions }))} height={180} />
        </Card>
        <Card className="grid grid-cols-2 gap-4 p-6">
          <Mini icon={<UsersRound />} label={tr('Team members')} value={o.today.members} />
          <Mini icon={<HardDrive />} label={tr('Files stored')} value={o.totalFiles} />
          <Mini icon={<Film />} label={tr('Videos (14 days)')} value={o.trend.reduce((s, t) => s + t.videos, 0)} />
          <Mini icon={<HardDrive />} label={tr('Storage used')} value={bytes(o.storageBytes)} />
        </Card>
      </div>

      <SectionTitle icon={<UsersRound />} action={
        <div className="relative w-40 sm:w-56"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" /><Input value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={tr('Filter team output by member')} placeholder={tr('Filter members')} className="h-9 pl-9 text-sm" /></div>
      }>{tr('Team output')}</SectionTitle>
      <DataTable data={o.members} columns={columns} filter={filter} onRowClick={(m) => router.push(`/u/${m.username}`)}
        mobileCard={(m) => (
          <div>
            <div className="flex items-center gap-3">
              <Avatar user={m} size={36} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{m.name}</p><p className="truncate text-xs text-muted">{m.jobTitle ?? '@' + m.username}</p></div>
              <span className="text-xs text-muted">{m.last_delivery ? timeAgo(m.last_delivery) : tr('No delivery')}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-orange-50 py-2"><div className="headline text-lg tabular-nums text-orange-600 dark:text-orange-300">{m.submissions_today}</div><div className="text-[.75rem] text-muted">{tr('deliveries today')}</div></div>
              <div className="rounded-xl bg-teal-50 py-2"><div className="headline text-lg tabular-nums text-teal-700">{m.videos_today}</div><div className="text-[.75rem] text-muted">{tr('videos today')}</div></div>
              <div className="rounded-xl bg-surface py-2"><div className="headline text-lg tabular-nums">{m.submissions_week}</div><div className="text-[.75rem] text-muted">{tr('this week')}</div></div>
            </div>
          </div>
        )} />

      <Card className="mt-8 p-6">
        <SectionTitle icon={<ActivityIcon />} action={<Link href="/admin/activity" className="text-sm font-medium text-teal-600 hover:underline">{tr('Full log')}</Link>}>{tr('Latest activity')}</SectionTitle>
        {activity.data ? <ActivityList items={activity.data} /> : activity.isError ? <Retry message={tr('Couldn’t load recent activity.')} retry={() => activity.refetch()} /> : <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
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

function Queue({ title, detail, link, href, rows, empty }: {
  title: string; detail: string; link: string; href: string; empty: string;
  rows: { href: string; title: string; detail: string; label: string; late?: boolean }[];
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-card">
      <header className="flex items-start justify-between gap-2 px-4 py-4 sm:px-5">
        <div><h2 className="headline text-lg">{title}</h2><p className="mt-1 text-xs text-muted">{detail}</p></div>
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 py-1 text-xs font-semibold text-teal-700 hover:underline">{link}<ArrowRight size={13} /></Link>
      </header>
      {rows.length ? <ul className="divide-y divide-line border-t border-line">
        {rows.map((row) => <li key={row.href}>
          <Link href={row.href} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface sm:px-5">
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.title}</span><span className="block truncate text-xs text-muted">{row.detail}</span></span>
            <span className={cn('shrink-0 rounded px-2 py-1 text-xs tabular-nums', row.late ? 'bg-orange-50 text-orange-600 dark:text-orange-300' : 'bg-surface text-ink-2')}>{row.label}</span>
          </Link>
        </li>)}
      </ul> : <p className="mx-4 mb-4 rounded-lg bg-surface px-4 py-5 text-sm text-muted">{empty}</p>}
    </section>
  );
}

function Retry({ message, retry }: { message: string; retry: () => void }) {
  return <div role="status" className="mb-4 rounded-lg border border-line p-4 text-sm">{message} <button onClick={retry} className="font-semibold text-teal-700 underline">{tr('Try again')}</button></div>;
}
