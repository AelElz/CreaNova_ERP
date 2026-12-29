'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Camera, Clapperboard, FolderKanban, ListChecks, MessagesSquare, Plus, Sparkles, X } from 'lucide-react';
import { api, assetUrl } from '@/lib/api';
import { useAway } from '@/lib/away';
import { prefetchDelivery, useToFix, useToReview } from '@/lib/deliveries';
import { timeAgo } from '@/lib/format';
import { locale, tr } from '@/lib/i18n';
import { readRecent, type Recent } from '@/lib/recent';
import { useMe } from '@/lib/session';
import type { MemberStats, Submission, Task } from '@/lib/types';
import { useDelivery } from '@/components/delivery-context';
import { DeliveryMedia } from '@/components/delivery-media';
import { FeedList } from '@/components/feed-list';
import { useShell } from '@/components/shell-context';
import { SignupApprovals } from '@/components/signup-approvals';
import { TaskRow } from '@/components/tasks/task-views';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/count-badge';
import { Select } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ErrorState, PageHeader, Skeleton } from '@/components/ui/misc';

export default function TodayPage() {
  return <Suspense><Today /></Suspense>;
}

function Today() {
  const params = useSearchParams();
  const me = useMe();
  const feed = params.get('view') === 'feed' || params.has('review') || params.has('type');
  const hour = new Date().getHours();
  const greet = hour < 12 ? tr('Good morning') : hour < 18 ? tr('Good afternoon') : tr('Good evening');
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader tabTitle={tr('Today')} title={`${greet}, ${me.name.split(' ')[0]}`}
        subtitle={<span className="first-letter:uppercase inline-block">{new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>} />
      <Hello />
      <Segmented label={tr('Today')} value={feed ? 'feed' : 'you'} className="mb-6"
        items={[{ value: 'you', label: tr('For you'), href: '/' }, { value: 'feed', label: tr('Studio feed'), href: '/?view=feed' }]} />
      {feed ? <Feed /> : <ForYou />}
    </div>
  );
}

/** For someone who has not opened the app for a few days. */
function Hello() {
  const me = useMe();
  const [days, dismiss] = useAway(me.id);
  if (!days) return null;
  return (
    <section role="status" className="brand-gradient mb-6 flex animate-fade-up items-center gap-4 rounded-2xl p-4 text-white md:p-5">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15"><Sparkles className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <h2 className="headline text-lg">{tr('Hello {name}, good to see you again!', { name: me.name.split(' ')[0] })}</h2>
        <p className="mt-0.5 text-sm text-white/85">{tr('It’s been {n} days. Here is what’s waiting for you.', { n: days })}</p>
      </div>
      <button type="button" onClick={dismiss} aria-label={tr('Close')} className="grid h-10 w-10 shrink-0 place-items-center self-start rounded-full hover:bg-white/15"><X className="h-4 w-4" /></button>
    </section>
  );
}

/** What needs this person now, each line with one thing to do. */
function ForYou() {
  const me = useMe();
  const { createTask } = useShell();
  const isAdmin = me.role === 'ADMIN';
  const review = useToReview(isAdmin);
  const fix = useToFix(true);
  const tasks = useQuery({ queryKey: ['tasks', 'list', 'assignee=me&open=1'], queryFn: () => api<Task[]>('/tasks?assignee=me&open=1') });
  const signups = useQuery({ queryKey: ['access', 'count'], queryFn: () => api<{ count: number }>('/access/pending-count'), enabled: isAdmin });
  const [allReviews, setAllReviews] = useState(false);

  if (tasks.isLoading || fix.isLoading || review.isLoading || signups.isLoading) return <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[68px]" />)}</div>;

  // Late first, then by date, then what is already started.
  const rank = (t: Task) => (t.dueDate ? new Date(t.dueDate).getTime() : 9e15) - (t.status === 'IN_PROGRESS' ? 1 : 0);
  const mine = (tasks.data ?? []).filter((t) => t.status !== 'IN_REVIEW' && t.status !== 'DONE' && t.status !== 'CANCELED').sort((a, b) => rank(a) - rank(b));
  const toReview = review.data ?? [];
  const toFix = fix.data ?? [];
  const failed = [tasks, fix, review].filter((q) => q.isError && !q.data);
  const clear = !failed.length && !mine.length && !toReview.length && !toFix.length && !signups.data?.count;

  return (
    <div className="space-y-8">
      {failed.length > 0 && <ErrorState inline what="part of your day" error={failed[0].error} retry={() => failed.forEach((q) => void q.refetch())} />}
      {isAdmin && <div className="empty:hidden [&>section]:mb-0"><SignupApprovals /></div>}
      {toFix.length > 0 && (
        <Section title={tr('Changes to make')} count={toFix.length}>
          {toFix.map((s) => <DeliveryRow key={s.id} s={s} action={tr('See changes')} detail={s.reviewNote ?? s.project.name} />)}
        </Section>
      )}
      {toReview.length > 0 && (
        <Section title={tr('Waiting for your review')} count={toReview.length}
          more={toReview.length > 4 && <button onClick={() => setAllReviews(!allReviews)} className="text-sm font-medium text-teal-700 hover:underline">{allReviews ? tr('Show less') : tr('Show all')}</button>}>
          {(allReviews ? toReview : toReview.slice(0, 4)).map((s) => <DeliveryRow key={s.id} s={s} action={tr('Review')} detail={`${s.author.name} · ${s.project.name} · ${timeAgo(s.createdAt)}`} />)}
        </Section>
      )}
      {mine.length > 0 && (
        <Section title={tr('Your tasks')} count={mine.length} more={<Link href="/tasks" className="text-sm font-medium text-teal-700 hover:underline">{tr('All tasks')}</Link>}>
          {mine.slice(0, 7).map((t) => <TaskRow key={t.id} t={t} showProject />)}
        </Section>
      )}
      {clear && (
        <div className="flex flex-col items-center rounded-2xl border border-line bg-card px-6 py-14 text-center">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-teal-500/10 text-teal-600">
            <svg viewBox="0 0 16 16" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path className="check-draw" d="m3.5 8.5 3 3 6-7" /></svg>
          </span>
          <p className="headline text-lg">{tr('Nothing needs you right now')}</p>
          <p className="mt-1 max-w-sm text-sm text-muted">{tr('New tasks and reviews show up here as soon as they come in.')}</p>
          <Button variant="outline" className="mt-5" onClick={() => createTask()}><Plus className="h-4 w-4" />{tr('Create a task')}</Button>
        </div>
      )}
      <PickUp />
      <GetStarted openTasks={tasks.data?.length ?? 0} />
    </div>
  );
}

function Section({ title, count, more, children }: { title: string; count: number; more?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline gap-2 px-1">
        <h2 className="headline text-base">{title}</h2><CountBadge count={count} /><span className="flex-1" />{more}
      </div>
      <div className="stagger overflow-hidden rounded-2xl border border-line bg-card">{children}</div>
    </section>
  );
}

function DeliveryRow({ s, action, detail }: { s: Submission; action: string; detail: string }) {
  const qc = useQueryClient();
  const cover = s.assets.find((a) => a.thumbnailKey);
  return (
    <div onPointerEnter={() => prefetchDelivery(qc, s.id)} className="relative flex items-center gap-3 border-b border-line/60 p-3 transition-colors last:border-b-0 hover:bg-hover/60">
      <DeliveryMedia id={s.id}>
        <span className="grid h-12 w-[76px] shrink-0 place-items-center overflow-hidden rounded-lg bg-surface text-muted">
          {cover ? <img src={assetUrl.thumb(cover.id)} alt="" className="h-full w-full object-cover" /> : <Clapperboard className="h-5 w-5" />}
        </span>
      </DeliveryMedia>
      <span className="min-w-0 flex-1">
        <Link href={`/deliveries/${s.id}`} prefetch className="block truncate text-base font-medium after:absolute after:inset-0">{s.title}{s.version > 1 && <span className="ml-1.5 text-sm font-normal text-muted">v{s.version}</span>}</Link>
        <span className="mt-0.5 block truncate text-xs text-muted">{detail}</span>
      </span>
      {/* the whole row is the link: this only shows where it leads */}
      <span aria-hidden className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-teal-700 max-sm:[&>span]:sr-only"><span>{action}</span><ArrowRight className="h-4 w-4" /></span>
    </div>
  );
}

const recentIcon = { project: FolderKanban, delivery: Clapperboard, task: ListChecks };
/** The last three things opened on this device. */
function PickUp() {
  const me = useMe();
  const [items, setItems] = useState<Recent[]>([]);
  useEffect(() => setItems(readRecent(me.id).slice(0, 3)), [me.id]);
  if (!items.length) return null;
  return (
    <section>
      <h2 className="headline mb-2 px-1 text-base">{tr('Pick up where you left off')}</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        {items.map((r) => {
          const Icon = recentIcon[r.kind];
          return (
            <Link key={r.href} href={r.href} prefetch className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5 transition-[background-color,transform] duration-100 hover:bg-hover active:scale-[0.98]">
              <Icon className="h-[18px] w-[18px] shrink-0 text-teal-600" />
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{r.label}</span>{r.hint && <span className="block truncate text-xs text-muted">{r.hint}</span>}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

const kinds = [
  { key: '', label: 'Everything' },
  { key: 'type=EDIT', label: 'Edited videos' },
  { key: 'type=FOOTAGE', label: 'Footage' },
  { key: 'type=DESIGN', label: 'Design' },
  { key: 'review=PENDING', label: 'Waiting review' },
];

function Feed() {
  const params = useSearchParams();
  const { openDelivery } = useDelivery();
  const asked = kinds.find(({ key }) => { const [field, value] = key.split('='); return field && params.get(field) === value; })?.key ?? '';
  const router = useRouter();
  const [k, v] = asked.split('=');
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{tr('Everything the studio delivers, live.')}</p>
        <Select value={asked} onChange={(e) => router.replace(e.target.value ? `/?view=feed&${e.target.value}` : '/?view=feed', { scroll: false })} aria-label={tr('Show')} className="w-auto shrink-0">
          {kinds.map((f) => <option key={f.key} value={f.key}>{tr(f.label)}</option>)}
        </Select>
      </div>
      <FeedList params={k ? { [k]: v } : {}} emptyAction={<Button onClick={() => openDelivery()}><Plus className="h-4 w-4" /> {tr('Post the first delivery')}</Button>} />
    </>
  );
}

/** First days only: disappears once done or dismissed. */
function GetStarted({ openTasks }: { openTasks: number }) {
  const me = useMe();
  const { createTask } = useShell();
  const { openDelivery } = useDelivery();
  const stats = useQuery({ queryKey: ['stats', 'member', me.id], queryFn: () => api<MemberStats>(`/stats/member/${me.id}`) });
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('cnh-onboarding-hidden') === '1'; } catch { return false; } });
  const [said, setSaid] = useState(() => { try { return localStorage.getItem('cnh-onboarding-chat') === '1'; } catch { return false; } });
  const steps = [
    { done: !!me.avatarKey, label: 'Add a profile photo', icon: Camera, href: '/settings' },
    { done: (stats.data?.total ?? 0) > 0, label: 'Post your first delivery', icon: Clapperboard, run: () => openDelivery() },
    { done: said, label: 'Say hi in #general', icon: MessagesSquare, href: '/chat', mark: () => { setSaid(true); try { localStorage.setItem('cnh-onboarding-chat', '1'); } catch {} } },
    { done: openTasks > 0, label: 'Create or pick up a task', icon: ListChecks, run: () => createTask() },
  ];
  const left = steps.filter((s) => !s.done);
  if (hidden || !left.length || !stats.data) return null;
  const next = left[0];
  const inner = <><next.icon className="h-[18px] w-[18px] text-teal-600" /><span className="flex-1 text-left text-sm font-medium">{tr(next.label)}</span><ArrowRight className="h-4 w-4 text-muted" /></>;
  const cls = 'flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface px-3 transition-colors hover:bg-hover';
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">{tr('Get started')} <span className="ml-1 font-normal tabular-nums text-muted">{steps.length - left.length}/{steps.length}</span></h2>
        <button onClick={() => { setHidden(true); try { localStorage.setItem('cnh-onboarding-hidden', '1'); } catch {} }} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover" aria-label={tr('Hide checklist')}><X className="h-4 w-4" /></button>
      </div>
      <div className="mb-3 h-1 overflow-hidden rounded-full bg-surface"><div className="h-full origin-left rounded-full bg-teal-500 transition-transform duration-500" style={{ transform: `scaleX(${(steps.length - left.length) / steps.length})` }} /></div>
      {next.href ? <Link href={next.href} onClick={next.mark} className={cls}>{inner}</Link> : <button onClick={next.run} className={cls}>{inner}</button>}
    </section>
  );
}
