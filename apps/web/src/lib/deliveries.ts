'use client';
import { useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, friendlyError } from './api';
import { tr } from './i18n';
import { useMe } from './session';
import type { Reaction, ReviewStatus, Submission, SubmissionDetail, Task } from './types';
import { useDelivery } from '@/components/delivery-context';
import { taskId } from '@/components/tasks/task-meta';

type Page = { items: Submission[]; nextCursor: string | null };

/** The studio feed, page by page. */
export const feedQuery = (qs: string) => ({
  queryKey: ['feed', qs],
  queryFn: ({ pageParam }: { pageParam: string }) => api<Page>(`/submissions?take=10${qs ? `&${qs}` : ''}${pageParam ? `&cursor=${pageParam}` : ''}`),
  initialPageParam: '',
  getNextPageParam: (last: Page) => last.nextCursor ?? undefined,
});

/** Changes one delivery everywhere it is cached, at once. Returns a function that puts it all back. */
async function patchDelivery(qc: QueryClient, id: string, change: (s: Submission) => Submission) {
  await Promise.all([qc.cancelQueries({ queryKey: ['feed'] }), qc.cancelQueries({ queryKey: ['delivery', id], exact: true })]);
  const before: [QueryKey, unknown][] = [
    ...qc.getQueriesData({ queryKey: ['feed'] }),
    [['delivery', id], qc.getQueryData(['delivery', id])],
  ];
  const edit = (items: Submission[]) => items.map((s) => (s.id === id ? change(s) : s));
  qc.setQueriesData<InfiniteData<Page> | Submission[]>({ queryKey: ['feed'] }, (old) =>
    !old ? old : Array.isArray(old) ? edit(old) : { ...old, pages: old.pages.map((p) => ({ ...p, items: edit(p.items) })) });
  qc.setQueryData<SubmissionDetail>(['delivery', id], (old) => (old ? { ...old, ...change(old) } : old));
  return () => before.forEach(([key, data]) => data !== undefined && qc.setQueryData(key, data));
}

/** A delivery already on screen somewhere: lets its page open with content instead of a grey skeleton. */
export function cachedDelivery(qc: QueryClient, id: string): SubmissionDetail | undefined {
  for (const [, data] of qc.getQueriesData<InfiniteData<Page> | Submission[]>({ queryKey: ['feed'] })) {
    const items = !data ? [] : Array.isArray(data) ? data : data.pages.flatMap((p) => p.items);
    const found = items.find((s) => s.id === id);
    if (found) return { ...found, linkedTasks: [] };
  }
}

export const prefetchDelivery = (qc: QueryClient, id: string) =>
  qc.prefetchQuery({ queryKey: ['delivery', id], queryFn: () => api<SubmissionDetail>(`/submissions/${id}`), staleTime: 30_000 });

export function useApprove(s: Pick<Submission, 'id' | 'title' | 'reviewStatus' | 'reviewNote'>) {
  const qc = useQueryClient();
  const refresh = () => ['feed', 'stats', 'delivery', 'tasks'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  return useMutation({
    mutationFn: (before: { status: ReviewStatus; note: string | null }) => api(`/submissions/${s.id}/review`, { method: 'PATCH', json: { status: 'APPROVED' satisfies ReviewStatus } }).then(() => before),
    onMutate: () => patchDelivery(qc, s.id, (d) => ({ ...d, reviewStatus: 'APPROVED', reviewNote: null })),
    onSuccess: (before) => toast.success(tr('“{title}” approved', { title: s.title }), { action: { label: tr('Undo'), onClick: () => {
      api(`/submissions/${s.id}/review`, { method: 'PATCH', json: { status: before.status, note: before.note ?? undefined } })
        .then(() => toast.success(tr('Approval undone')))
        .catch((e) => toast.error(`${tr('Couldn’t undo.')} ${friendlyError(e)}`))
        .finally(refresh);
    } } }),
    onError: (e, _v, undo) => { undo?.(); toast.error(friendlyError(e)); },
    onSettled: refresh,
  });
}

export function useReact(id: string) {
  const me = useMe();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (emoji: Reaction['emoji']) => api<Reaction[]>(`/submissions/${id}/reactions`, { method: 'POST', json: { emoji } }),
    onMutate: (emoji) => patchDelivery(qc, id, (d) => {
      const mine = (r: Reaction) => r.emoji === emoji && r.userId === me.id;
      const now = d.reactions ?? [];
      return { ...d, reactions: now.some(mine) ? now.filter((r) => !mine(r)) : [...now, { emoji, userId: me.id }] };
    }),
    onError: (e, _v, undo) => { undo?.(); toast.error(friendlyError(e)); },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['feed'] }); qc.invalidateQueries({ queryKey: ['delivery', id], exact: true }); },
  });
}

type Lite = Pick<Submission, 'id' | 'title' | 'version'> & { project: { id: string }; author: { id: string } };
/** Only the newest version of each piece of work: once v2 is in, v1 needs nobody. */
export function latestVersions<T extends Lite>(items: T[]): T[] {
  const key = (s: Lite) => `${s.project.id}|${s.author.id}|${s.title.trim().toLowerCase()}`;
  const top = new Map<string, number>();
  for (const s of items) top.set(key(s), Math.max(top.get(key(s)) ?? 0, s.version));
  return items.filter((s) => s.version === top.get(key(s)));
}

/** Follows a list page by page, newest first. 5 pages (250 deliveries) at most, so Today always opens fast. */
async function pages(query: string, enough: (last: Submission) => boolean = () => false) {
  const items: Submission[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 5; i++) {
    const page: Page = await api<Page>(`/submissions?${query}&take=50${cursor ? `&cursor=${cursor}` : ''}`);
    items.push(...page.items);
    cursor = page.nextCursor;
    if (!cursor || enough(items[items.length - 1])) break;
  }
  return items;
}

/**
 * Deliveries in one review state, plus everything posted after the oldest of them.
 * Without the newer ones, an old v1 would come back as soon as its v2 is approved.
 */
async function withNewer(review: ReviewStatus, scope = '') {
  const found = await pages(`review=${review}${scope}`);
  if (!found.length) return found;
  const since = found[found.length - 1].createdAt;
  const newer = await pages(scope.slice(1), (last) => last.createdAt <= since);
  return [...new Map([...found, ...newer].map((s) => [s.id, s])).values()];
}

/** Deliveries waiting for an admin, the one that has waited longest first. */
export function useToReview(enabled: boolean) {
  return useQuery({
    queryKey: ['feed', 'to-review'], enabled,
    queryFn: () => withNewer('PENDING'),
    select: (items) => latestVersions(items).filter((s) => s.reviewStatus === 'PENDING').sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  });
}

/** My own deliveries that came back with changes to make. */
export function useToFix(enabled: boolean) {
  const me = useMe();
  return useQuery({
    queryKey: ['feed', 'mine', me.id], enabled,
    queryFn: () => withNewer('CHANGES_REQUESTED', `&authorId=${me.id}`),
    select: (items) => latestVersions(items).filter((s) => s.reviewStatus === 'CHANGES_REQUESTED').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  });
}

/** Opens the composer for the next version. If the work belongs to an open task, the task follows the new version. */
export function useSendNewVersion(s: Pick<Submission, 'id' | 'title' | 'type'> & { project: { id: string } } | undefined) {
  const me = useMe();
  const { openDelivery } = useDelivery();
  return useMutation({
    mutationFn: async () => {
      if (!s) return;
      const { linkedTasks } = await api<SubmissionDetail>(`/submissions/${s.id}`);
      const tasks = await Promise.all(linkedTasks.map((t) => api<Task>(`/tasks/${t.id}`)));
      const t = tasks.find((x) => x.status !== 'DONE' && x.status !== 'CANCELED' && (me.role === 'ADMIN' || x.assignee?.id === me.id || x.creator.id === me.id));
      openDelivery(s.project.id, t && { id: t.id, label: taskId(t), title: s.title, projectName: t.project.name, previousDeliveryId: s.id }, { title: s.title, type: s.type });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
}
