import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';

/** The small red dot that says "something new here". Never a number. */
export function NewDot({ show, className }: { show?: boolean; className?: string }) {
  if (!show) return null;
  return <span className={cn('animate-confirm block h-2.5 w-2.5 shrink-0 rounded-full bg-alert', className)}><span className="sr-only">{tr('New')}</span></span>;
}
