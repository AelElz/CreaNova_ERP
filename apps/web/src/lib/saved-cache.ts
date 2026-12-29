'use client';
import type { QueryClient } from '@tanstack/react-query';

/**
 * The first screen as it was last time, so the app opens with content and refreshes it a moment later.
 * Only what Today needs, never chat messages. Gone on sign-out, when the session ended, after 3 days,
 * and after an update of the app.
 */
const KEY = 'cnh-saved';
const MAX_AGE = 3 * 86_400_000;
const VERSION = process.env.BUILD_STAMP;
type Entry = { key: readonly unknown[]; data: unknown; at: number };
type Saved = { v?: string; at: number; entries: Entry[] };

const keep = ([a, b, c]: readonly unknown[]) =>
  a === 'me' || (a === 'feed' && (b === 'to-review' || b === 'mine')) || (a === 'tasks' && b === 'list' && String(c).startsWith('assignee=me'))
  || (a === 'access' && b === 'count') || (a === 'notifications' && b === 'count') || (a === 'chat' && b === 'unread')
  || (a === 'stats' && b === 'member') || (a === 'projects' && b === '');

export function clearSaved() {
  try { localStorage.removeItem(KEY); } catch {}
}

export function restoreSaved(qc: QueryClient) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (!saved) return;
    if (saved.v !== VERSION || Date.now() - saved.at > MAX_AGE) return clearSaved();
    for (const e of saved.entries) if (qc.getQueryData(e.key) === undefined) qc.setQueryData(e.key, e.data, { updatedAt: e.at });
  } catch { clearSaved(); }
}

/** Saves when the app goes to the background: that never costs a frame while someone is using it. */
export function keepSaved(qc: QueryClient) {
  const save = () => {
    if (document.visibilityState !== 'hidden') return;
    try {
      const all = qc.getQueryCache().getAll().filter((q) => q.state.status === 'success' && q.state.data !== undefined && keep(q.queryKey));
      if (!all.some((q) => q.queryKey[0] === 'me')) return;
      const saved: Saved = { v: VERSION, at: Date.now(), entries: all.map((q) => ({ key: q.queryKey, data: q.state.data, at: q.state.dataUpdatedAt })) };
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch { clearSaved(); }
  };
  document.addEventListener('visibilitychange', save);
  return () => document.removeEventListener('visibilitychange', save);
}
