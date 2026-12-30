'use client';
import { useParams } from 'next/navigation';
import { ChatSidebar } from '@/components/chat/chat-sidebar';
import { SwipeBack } from '@/components/chat/swipe-back';
import { cn } from '@/lib/utils';

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id?: string }>();
  // clip, not hidden: the drawer waiting off screen must not make this box scroll sideways
  return (
    <div className="relative flex h-full overflow-clip">
      <title>Chat · CreaNova Hub</title>
      {/* phones: the list stays mounted underneath an open conversation, so the back-swipe reveals it */}
      <ChatSidebar className={cn(id && 'max-md:absolute max-md:inset-0')} />
      <div key={id ? 'conversation' : 'none'} className={cn('min-w-0 flex-1', id && 'conversation-in', id ? 'max-md:absolute max-md:inset-0 max-md:z-10' : 'max-md:hidden')}>
        {id ? <SwipeBack href="/chat">{children}</SwipeBack> : children}
      </div>
    </div>
  );
}
