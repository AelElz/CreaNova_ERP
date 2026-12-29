'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export const SHORTCUTS: { keys: string; label: string; group: string }[] = [
  { keys: '⌘ K', label: 'Search & command menu', group: 'General' },
  { keys: '?', label: 'Show keyboard shortcuts', group: 'General' },
  { keys: 'C', label: 'Create a task', group: 'Create' },
  { keys: 'D', label: 'New delivery', group: 'Create' },
  { keys: 'M', label: 'New message', group: 'Create' },
  { keys: 'G then T', label: 'Go to Today', group: 'Navigate' },
  { keys: 'G then I', label: 'Go to notifications', group: 'Navigate' },
  { keys: 'G then M', label: 'Go to Tasks', group: 'Navigate' },
  { keys: 'G then C', label: 'Go to Chat', group: 'Navigate' },
  { keys: 'G then P', label: 'Go to Projects', group: 'Navigate' },
  { keys: 'G then L', label: 'Go to Files', group: 'Navigate' },
  { keys: 'G then K', label: 'Go to Calendar', group: 'Navigate' },
  { keys: 'Enter', label: 'Send message', group: 'Chat' },
  { keys: 'Shift Enter', label: 'New line in a message', group: 'Chat' },
  { keys: '↑', label: 'Edit your last message (empty box)', group: 'Chat' },
  { keys: 'Esc', label: 'Close panel / cancel', group: 'Chat' },
];

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

/** Linear-style single-key shortcuts (ignored while typing). */
export function useGlobalShortcuts(actions: { createTask: () => void; newDelivery: () => void; newMessage: () => void; showHelp: () => void }) {
  const router = useRouter();
  const pendingG = useRef(0);
  const ref = useRef(actions);
  ref.current = actions;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const k = e.key.toLowerCase();
      if (Date.now() - pendingG.current < 1200) {
        const go: Record<string, string> = { t: '/', f: '/', i: '/inbox', m: '/tasks', c: '/chat', p: '/projects', l: '/library', k: '/calendar', h: '/help' };
        pendingG.current = 0;
        if (go[k]) { e.preventDefault(); router.push(go[k]); }
        return;
      }
      if (k === 'g') { pendingG.current = Date.now(); return; }
      if (k === 'c') { e.preventDefault(); ref.current.createTask(); }
      else if (k === 'd') { e.preventDefault(); ref.current.newDelivery(); }
      else if (k === 'm') { e.preventDefault(); ref.current.newMessage(); }
      else if (e.key === '?') { e.preventDefault(); ref.current.showHelp(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);
}
