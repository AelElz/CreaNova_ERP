'use client';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { prefetchConversation } from './conversation';
import { feedQuery } from './deliveries';
import type { ChannelList, Project, Task } from './types';

/** Once the first page is up, quietly loads what the other tabs show, so they open with content. */
export function useWarmUp(more: () => void) {
  const qc = useQueryClient();
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const timer = setTimeout(async () => {
      more();
      const staleTime = 15_000;
      await Promise.all([
        qc.prefetchQuery({ queryKey: ['tasks', 'list', 'assignee=me'], queryFn: () => api<Task[]>('/tasks?assignee=me'), staleTime }),
        qc.prefetchQuery({ queryKey: ['chat', 'channels'], queryFn: () => api<ChannelList>('/chat/channels'), staleTime }),
        qc.prefetchQuery({ queryKey: ['projects', ''], queryFn: () => api<Project[]>('/projects?'), staleTime }),
        qc.prefetchInfiniteQuery({ ...feedQuery(''), staleTime }),
      ]);
      qc.getQueryData<ChannelList>(['chat', 'channels'])?.channels.slice(0, 4).forEach((c) => prefetchConversation(qc, c.id));
    }, 1200);
    return () => clearTimeout(timer);
  }, [qc]); // eslint-disable-line react-hooks/exhaustive-deps
}
