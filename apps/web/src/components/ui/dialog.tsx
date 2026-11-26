'use client';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Centered dialog on desktop; on phones it becomes a bottom sheet (thumb-reachable,
 * slides up, respects the home-indicator safe area).
 */
export function Dialog({
  open, onOpenChange, title, description, icon, children, className, footer,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <D.Content
          className={cn(
            'fixed z-50 flex flex-col bg-card shadow-float focus:outline-none',
            // phone: bottom sheet
            'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)] data-[state=open]:animate-sheet-up',
            // tablet/desktop: centered card
            'md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[90vh] md:w-[calc(100vw-32px)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:pb-0 md:data-[state=open]:animate-fade-up',
            className,
          )}
        >
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line md:hidden" aria-hidden />
          <div className="flex items-start gap-3 border-b border-line/70 px-5 py-4 md:px-6 md:py-5">
            {icon && <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600">{icon}</div>}
            <div className="min-w-0 flex-1">
              <D.Title className="headline text-[17px]">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-[13px] text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-hover hover:text-ink md:h-8 md:w-8" aria-label="Close">
              <X className="h-5 w-5" />
            </D.Close>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 py-5 md:px-6">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line/70 px-6 py-4">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
