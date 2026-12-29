'use client';
import * as M from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Menu({ trigger, children, align = 'end', className }: { trigger: ReactNode; children: ReactNode; align?: 'start' | 'end'; className?: string }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={6}
          // A choice that opens a dialog hands the cursor to that dialog: don't pull it back to the menu button.
          // The menu also closes without a fade: while it fades it would hold on to the cursor.
          onCloseAutoFocus={(e) => { const at = document.activeElement; if (at && at !== document.body) e.preventDefault(); }}
          className={cn('z-50 min-w-48 origin-[var(--radix-dropdown-menu-content-transform-origin)] rounded-xl border border-line/70 bg-card p-1.5 shadow-float lg:bg-card/90 lg:backdrop-blur-xl lg:backdrop-saturate-150 animate-menu-in', className)}>
          {children}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

export function MenuItem({ icon, children, onSelect, danger }: { icon?: ReactNode; children: ReactNode; onSelect?: () => void; danger?: boolean }) {
  return (
    <M.Item
      onSelect={onSelect}
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors data-[highlighted]:bg-hover max-md:py-3 max-md:text-base',
        danger ? 'text-red-600' : 'text-ink',
      )}
    >
      {icon && <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
      {children}
    </M.Item>
  );
}

export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-line/70" />;
