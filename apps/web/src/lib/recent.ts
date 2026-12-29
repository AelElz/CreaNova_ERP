'use client';
import { useEffect } from 'react';

/** The last things this person opened, on this device. Shown first in search, so going back takes one step. */
export type Recent = { kind: 'project' | 'delivery' | 'task'; label: string; hint?: string; href: string };
const KEY = 'cnh-recent';
const MAX = 6;

export function readRecent(userId: string): Recent[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved?.user === userId && Array.isArray(saved.items) ? saved.items : [];
  } catch { return []; }
}

export function useRecordRecent(userId: string, item: Recent | null) {
  const { kind, label, hint, href } = item ?? {};
  useEffect(() => {
    if (!kind || !label || !href) return;
    const items = [{ kind, label, hint, href }, ...readRecent(userId).filter((r) => r.href !== href)].slice(0, MAX);
    try { localStorage.setItem(KEY, JSON.stringify({ user: userId, items })); } catch {}
  }, [userId, kind, label, hint, href]);
}

/** The project used last time is almost always the one wanted next. Kept per person: computers get shared. */
const LAST = 'cnh-last-project';
export function lastProject(userId: string): string {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST) ?? 'null');
    return saved?.user === userId && typeof saved.id === 'string' ? saved.id : '';
  } catch { return ''; }
}
export const rememberProject = (userId: string, id: string) => { try { localStorage.setItem(LAST, JSON.stringify({ user: userId, id })); } catch {} };

export const clearRecent = () => { try { localStorage.removeItem(KEY); localStorage.removeItem(LAST); } catch {} };
