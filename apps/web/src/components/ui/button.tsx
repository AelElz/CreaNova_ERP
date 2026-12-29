import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'outline';
type Size = 'sm' | 'md' | 'lg' | 'icon';

const variants: Record<Variant, string> = {
  primary: 'bg-teal-600 text-white hover:bg-teal-500 shadow-sm dark:bg-teal-500 dark:hover:bg-teal-400',
  accent: 'bg-action text-action-ink ring-1 ring-inset ring-action-ink/10 hover:bg-action-hover shadow-sm shadow-orange-500/20',
  secondary: 'bg-surface text-ink hover:bg-hover border border-line/60',
  outline: 'border border-line bg-card text-ink hover:bg-hover shadow-[0_1px_1px_rgb(0_0_0/0.03)]',
  ghost: 'text-ink-2 hover:bg-hover',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};
const sizes: Record<Size, string> = {
  sm: 'min-h-8 max-md:min-h-11 px-2.5 text-sm gap-1.5',
  md: 'min-h-9 px-3 text-sm gap-1.5 max-md:min-h-11',
  lg: 'h-11 px-5 text-base gap-2',
  icon: 'size-9 justify-center max-md:size-11',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 select-none items-center rounded-lg font-medium transition-[transform,background-color,box-shadow,opacity] duration-100 ease-out active:scale-[0.97] active:duration-75 disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
});
