'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { NewDot } from './new-dot';

type Item<T extends string> = { value: T; label: string; count?: number; news?: boolean; href?: string };

/**
 * One choice out of a few, with a highlight that slides to the new choice. The slide is a CSS
 * transition, so changing your mind half-way redirects it instead of restarting it.
 * Items with an href are links (tabs between pages), the others are buttons.
 */
export function Segmented<T extends string>({ value, onChange, items, label, className }: {
  value: T; onChange?: (v: T) => void; items: Item<T>[]; label: string; className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const on = el.querySelector<HTMLElement>('[data-on="true"]');
      setPill((p) => (on ? (p?.x === on.offsetLeft && p.w === on.offsetWidth ? p : { x: on.offsetLeft, w: on.offsetWidth }) : null));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, items.length]);
  // No slide on first paint: it only means something after a choice.
  useEffect(() => { const t = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(t); }, []);

  return (
    <div ref={root} role={onChange ? 'group' : 'navigation'} aria-label={label}
      className={cn('relative inline-flex max-w-full overflow-x-auto rounded-xl bg-surface p-1 no-bar', className)}>
      {pill && (
        <span aria-hidden className={cn('absolute inset-y-1 left-0 rounded-lg bg-card shadow-sm ring-1 ring-line/70', ready && 'transition-[transform,width] duration-200 ease-[cubic-bezier(.22,1,.36,1)]')}
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }} />
      )}
      {items.map((it) => {
        const on = it.value === value;
        const cls = cn('relative z-[1] inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors max-md:py-2.5', on ? 'text-ink' : 'text-muted hover:text-ink');
        const inner = <>{it.label}{it.news ? <NewDot show={!!it.count} className="h-2 w-2" /> : !!it.count && <span className="text-xs tabular-nums text-muted">{it.count}</span>}</>;
        return it.href
          ? <Link key={it.value} href={it.href} data-on={on} aria-current={on ? 'page' : undefined} className={cls}>{inner}</Link>
          : <button key={it.value} type="button" data-on={on} aria-pressed={on} onClick={() => onChange?.(it.value)} className={cls}>{inner}</button>;
      })}
    </div>
  );
}
