import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { assetUrl } from '@/lib/api';
import type { UserMini } from '@/lib/types';

export function Avatar({ user, size = 36, className }: { user: Pick<UserMini, 'id' | 'name' | 'avatarKey'>; size?: number; className?: string }) {
  const src = assetUrl.avatar(user.id, user.avatarKey);
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-100 font-semibold text-teal-700 ring-2 ring-card', className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

const tones = {
  teal: 'bg-teal-50 text-teal-700',
  orange: 'bg-orange-50 text-orange-600 dark:text-orange-300',
  gray: 'bg-surface text-muted',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  red: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
} as const;

export function Badge({ children, tone = 'gray', className }: { children: ReactNode; tone?: keyof typeof tones; className?: string }) {
  return <span className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-3xl border border-line/60 bg-card shadow-card dark:shadow-none', className)}>{children}</div>;
}

/** Page header: icon + optional brand eyebrow + headline + subtitle + actions. Also sets the browser tab title. */
export function PageHeader({
  icon, title, subtitle, actions, eyebrow, tabTitle,
}: { icon: ReactNode; title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string; tabTitle?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <title>{`${tabTitle ?? title} · CreaNova Hub`}</title>
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-500 text-white shadow-lg shadow-teal-500/25 [&>svg]:h-6 [&>svg]:w-6">{icon}</div>
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow text-[15px] leading-none text-teal-600">{eyebrow}</p>}
          <h1 className="headline text-[28px] leading-tight md:text-[34px]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[15px] text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="headline flex items-center gap-2 text-xl [&>svg]:h-5 [&>svg]:w-5 [&>svg]:text-teal-500">
        {icon}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-surface/50 px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-teal-500 shadow-card [&>svg]:h-7 [&>svg]:w-7">{icon}</div>
      <p className="headline text-lg">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <div className={cn('h-6 w-6 animate-spin rounded-full border-2 border-teal-200 border-t-teal-500', className)} />;
}

export function StatTile({ icon, label, value, hint, accent }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <Card className="p-5">
      <div className={cn('mb-3 flex h-9 w-9 items-center justify-center rounded-xl [&>svg]:h-[18px] [&>svg]:w-[18px]', accent ? 'bg-orange-50 text-orange-500' : 'bg-teal-50 text-teal-600')}>{icon}</div>
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="headline mt-0.5 text-3xl tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </Card>
  );
}

// ── Skeletons (shown while data loads — feels faster than a spinner) ──────────
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-xl', className)} />;
}

export function FeedSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="space-y-5">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="overflow-hidden">
          <div className="flex items-center gap-3 p-5">
            <Skeleton className="h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-1/3" /></div>
          </div>
          <div className="space-y-2 px-5 pb-4"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div>
          <Skeleton className="aspect-video w-full rounded-none" />
          <div className="h-12" />
        </Card>
      ))}
    </div>
  );
}

export function GridSkeleton({ count = 6, aspect = 'aspect-video', className }: { count?: number; aspect?: string; className?: string }) {
  return (
    <div className={cn('grid gap-5 sm:grid-cols-2 xl:grid-cols-3', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-2.5">
          <Skeleton className={cn('w-full rounded-2xl', aspect)} />
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div>
      <div className="mb-8 flex items-center gap-4">
        <Skeleton className="h-12 w-12 rounded-2xl" />
        <div className="space-y-2"><Skeleton className="h-7 w-56" /><Skeleton className="h-3.5 w-72" /></div>
      </div>
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-3xl" />)}
      </div>
      <Skeleton className="h-64 rounded-3xl" />
    </div>
  );
}
