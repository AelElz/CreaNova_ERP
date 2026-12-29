'use client';
import { createElement, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell } from 'lucide-react';
import type { Task } from './types';
import { directBase } from './api';

type HubEvent =
  | { type: 'feed'; submissionId?: string }
  | { type: 'notification'; id: string; title: string }
  | { type: 'asset'; assetId: string; status: string }
  | { type: 'tasks' }
  | { type: 'ping' };

/** Live updates over Server-Sent Events: the feed, notifications and file status refresh instantly. */
export function useLiveEvents(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let closed = false;
    const connect = () => {
      es = new EventSource(`${directBase()}/events`, { withCredentials: true });
      es.onmessage = (msg) => {
        let e: HubEvent;
        try { e = JSON.parse(msg.data); } catch { return; }
        if (e.type === 'feed') {
          qc.invalidateQueries({ queryKey: ['feed'] });
          qc.invalidateQueries({ queryKey: ['stats'] });
          qc.invalidateQueries({ queryKey: ['projects'] });
          if (e.submissionId) {
            qc.invalidateQueries({
              queryKey: ['tasks', 'one'],
              predicate: (query) => (query.state.data as Task | undefined)?.submissionId === e.submissionId,
            });
            qc.invalidateQueries({ queryKey: ['delivery', e.submissionId] });
            qc.invalidateQueries({ queryKey: ['comments', e.submissionId] });
          }
        } else if (e.type === 'notification') {
          qc.invalidateQueries({ queryKey: ['notifications'] });
          toast(e.title, { icon: createElement(Bell, { className: 'h-[18px] w-[18px] fill-alert text-alert' }) });
        } else if (e.type === 'tasks') {
          qc.invalidateQueries({ queryKey: ['tasks'] });
        } else if (e.type === 'asset') {
          qc.invalidateQueries({ queryKey: ['feed'] });
          qc.invalidateQueries({ queryKey: ['library'] });
          qc.invalidateQueries({ queryKey: ['delivery'] });
        }
      };
      es.onerror = () => {
        es?.close();
        if (!closed) retry = setTimeout(connect, 5000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      es?.close();
    };
  }, [enabled, qc]);
}
