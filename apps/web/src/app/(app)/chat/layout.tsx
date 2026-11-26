'use client';
import { useParams } from 'next/navigation';
import { ChatSidebar } from '@/components/chat/chat-sidebar';
import { cn } from '@/lib/utils';

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id?: string }>();
  return (
    <div className="flex h-full overflow-hidden">
      <title>Chat · CreaNova Hub</title>
      {/* on phones: list OR conversation */}
      <ChatSidebar className={cn(id ? 'max-md:hidden' : '')} />
      <div className={cn('min-w-0 flex-1', !id && 'max-md:hidden')}>{children}</div>
    </div>
  );
}
