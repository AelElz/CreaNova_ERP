'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MessagesSquare } from 'lucide-react';
import { useChannels } from '@/components/chat/chat-sidebar';
import { useShell } from '@/components/shell-context';
import { Button } from '@/components/ui/button';
import { tr } from '@/lib/i18n';

export default function ChatHome() {
  const router = useRouter();
  const { newMessage } = useShell();
  const list = useChannels();
  // On desktop, jump straight into the most recent conversation
  useEffect(() => {
    const first = list.data?.channels[0];
    if (first && window.matchMedia('(min-width: 768px)').matches) router.replace(`/chat/${first.id}`);
  }, [list.data, router]);
  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 ring-1 ring-teal-500/20"><MessagesSquare className="h-6 w-6" /></span>
      <h2 className="headline text-lg">{tr('Studio chat')}</h2>
      <p className="mt-1 max-w-sm text-[13px] text-muted">{tr('Channels for the whole studio, a chat per project, and direct messages — with files, voice notes and calls.')}</p>
      <div className="mt-5 flex gap-2"><Button onClick={() => newMessage('dm')}>{tr('New message')}</Button><Button variant="outline" onClick={() => newMessage('channel')}>{tr('Create channel')}</Button></div>
    </div>
  );
}
