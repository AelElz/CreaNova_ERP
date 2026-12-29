import { cn } from '@/lib/utils';

/** The red "something new" number. It pops when the number changes. */
export function CountBadge({ count, className }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span key={count} className={cn('animate-confirm min-w-[18px] rounded-full bg-alert px-1 text-center text-[.6875rem] font-bold leading-[18px] tabular-nums text-white', className)}>
      {count > 99 ? '99+' : count}
    </span>
  );
}
