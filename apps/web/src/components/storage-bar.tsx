'use client';
import { useQuery } from '@tanstack/react-query';
import { HardDrive } from 'lucide-react';
import { api } from '@/lib/api';
import { bytes } from '@/lib/format';
import { tr } from '@/lib/i18n';
import type { StorageSpace } from '@/lib/types';
import { cn } from '@/lib/utils';

const look = {
  ok: { bar: 'bg-teal-500', chip: 'bg-teal-50 text-teal-700', label: 'Healthy', advice: '' },
  low: { bar: 'bg-orange-500', chip: 'bg-orange-50 text-orange-600', label: 'Getting full', advice: 'Plan to free up space or add a drive soon.' },
  full: { bar: 'bg-red-500', chip: 'bg-red-500/10 text-red-600 dark:text-red-400', label: 'Almost full', advice: 'Uploads may start to fail. Free up space or add a drive now.' },
};

/** A health bar for the files drive: it is full when the drive is empty, and drains as space runs out. Admins only. */
export function StorageBar({ className }: { className?: string }) {
  const space = useQuery({ queryKey: ['stats', 'storage'], queryFn: () => api<StorageSpace>('/stats/storage'), refetchInterval: 60_000 });
  const s = space.data;
  const box = cn('min-h-[132px] rounded-2xl border border-line bg-card p-4 sm:p-5', className);
  const title = <h2 className="flex items-center gap-2 text-base font-semibold"><HardDrive className="h-[18px] w-[18px] text-teal-600 dark:text-teal-300" />{tr('Storage')}</h2>;

  if (space.isError) {
    return (
      <section className={box}>
        {title}
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{tr('The storage drive can’t be read right now. Check that it is connected to the hub computer.')}</p>
        <button type="button" onClick={() => space.refetch()} className="mt-2 text-sm font-semibold text-teal-700 underline">{tr('Try again')}</button>
      </section>
    );
  }
  if (!s) return <section className={cn(box, 'skeleton')} aria-hidden />;

  const left = Math.min(100, (s.free / s.total) * 100);
  const { bar, chip, label, advice } = look[s.level];
  return (
    <section className={box}>
      <div className="flex items-center justify-between gap-3">
        {title}
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', chip)}>{tr(label)}</span>
      </div>
      <p className="mt-3 flex items-baseline justify-between gap-3">
        <span className="headline text-2xl tabular-nums">{tr('{size} left', { size: bytes(s.free) })}</span>
        <span className="text-sm tabular-nums text-muted">{left < 1 ? '<1' : Math.floor(left)}%</span>
      </p>
      <div role="meter" aria-label={tr('Storage space left')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(left)} className="mt-2 h-3 overflow-hidden rounded-full bg-surface">
        <div className={cn('h-full min-w-3 rounded-full', bar)} style={{ width: `${left}%` }} />
      </div>
      <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
        <span>{tr('{used} used of {total}', { used: bytes(s.total - s.free), total: bytes(s.total) })}</span>
        <span>{tr('CreaNova files: {size}', { size: bytes(s.hub) })}</span>
      </p>
      {advice && <p role="status" className="mt-2 text-sm font-medium">{tr(advice)}</p>}
    </section>
  );
}
