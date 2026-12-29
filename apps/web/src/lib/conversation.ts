'use client';
import type { QueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { ChannelDetail, ChatMessage } from './types';

export type MessagePage = { items: ChatMessage[]; hasMore: boolean };

export const channelQuery = (id: string) => ({ queryKey: ['chat', 'channel', id], queryFn: () => api<ChannelDetail>(`/chat/channels/${id}`) });
export const messagesQuery = (id: string) => ({
  queryKey: ['chat', 'messages', id],
  queryFn: ({ pageParam }: { pageParam: string }) => api<MessagePage>(`/chat/channels/${id}/messages${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''}`),
  initialPageParam: '',
  getNextPageParam: (last: MessagePage) => (last.hasMore ? last.items[0]?.createdAt : undefined),
});

/** Loads a conversation before it is opened. Reading it still only happens when it is on screen. */
export function prefetchConversation(qc: QueryClient, id: string) {
  void qc.prefetchQuery({ ...channelQuery(id), staleTime: 15_000 });
  void qc.prefetchInfiniteQuery({ ...messagesQuery(id), staleTime: 15_000 });
}
