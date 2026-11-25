import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { assetUrl } from '@/lib/api';
import type { UserMini } from '@/lib/types';

export function Avatar({ user, size = 36, className }: { user: Pick<UserMini, 'id' | 'name' | 'avatarKey'>; size?: number; className?: string }) {
  const src = assetUrl.avatar(user.id, user.avatarKey);
  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-100 font-semibold text-teal-700 ring-2 ring-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

const tones = {
  teal: 'bg-teal-50 text-teal-700',
  orange: 'bg-orange-50 text-orange-600',
  gray: 'bg-surface text-muted',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-600',
} as const;

export function Badge({ children, tone = 'gray', className }: { children: ReactNode; tone?: keyof typeof tones; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-3xl border border-line/60 bg-white shadow-card', className)}>{children}</div>;
}

/** Page header: icon + headline + subtitle + actions. */
export function PageHeader({ icon, title, subtitle, actions }: { icon: ReactNode; title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500 text-white shadow-lg shadow-teal-500/25 [&>svg]:h-6 [&>svg]:w-6">{icon}</div>
        <div>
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
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-teal-500 shadow-card [&>svg]:h-7 [&>svg]:w-7">{icon}</div>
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
