'use client';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { haptic, project, rubberband, spring, VelocityTracker, type SpringHandle } from '@/lib/spring';
import { tr } from '@/lib/i18n';

const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

/**
 * Centered dialog on desktop (materializes with a spring); a physical bottom sheet on phones:
 *  - follows the finger 1:1 from the grab point, rubber-bands when pulled up,
 *  - on release projects the flick: dismisses with the finger's velocity or springs back,
 *  - can be grabbed again mid-animation (interruptible — always continues from the live value),
 *  - leaves the way it came for every close (button, backdrop, Esc, or the parent closing it).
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
  const [mounted, setMounted] = useState(open);
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const anim = useRef<SpringHandle | null>(null);
  const pos = useRef(0); // phone: translateY px · desktop: presence 0..1
  const phone = useRef(false);
  const drag = useRef<{ offset: number; tracker: VelocityTracker } | null>(null);

  const height = () => content.current?.offsetHeight ?? 600;
  const tall = useRef(600); // measured when a movement starts, not again on every frame

  const paint = useCallback((v: number) => {
    pos.current = v;
    const el = content.current;
    const ov = overlay.current;
    if (!el) return;
    if (phone.current) {
      const h = tall.current;
      el.style.opacity = '1';
      el.style.transform = `translate3d(0, ${v}px, 0)`;
      if (ov) ov.style.opacity = String(Math.max(0, Math.min(1, 1 - v / h)));
    } else {
      el.style.transform = `scale(${0.96 + 0.04 * v})`;
      el.style.opacity = String(v);
      if (ov) ov.style.opacity = String(v);
    }
  }, []);

  const animateTo = useCallback((target: number, opts: { dampingRatio?: number; response?: number; velocity?: number } = {}, done?: () => void) => {
    tall.current = height();
    const from = anim.current ? anim.current.stop().value : pos.current;
    anim.current = spring(from, target, { ...opts, onUpdate: paint, onComplete: () => { anim.current = null; done?.(); } });
  }, [paint]);

  // open → mount; close (from anywhere) → animate out along the entry path, then unmount
  useEffect(() => {
    if (open) setMounted(true);
    else if (mounted) {
      if (phone.current) animateTo(height(), { dampingRatio: 1, response: 0.2 }, () => setMounted(false));
      else animateTo(0, { dampingRatio: 1, response: 0.15 }, () => setMounted(false));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // enter animation, started the moment the sheet element attaches (Radix portals mount one render later)
  const openRef = useRef(open);
  openRef.current = open;
  const setContent = useCallback((node: HTMLDivElement | null) => {
    content.current = node;
    if (!node || !openRef.current) return;
    phone.current = isPhone();
    tall.current = node.offsetHeight || window.innerHeight;
    paint(phone.current ? tall.current : 0);
    // no overshoot on entry — bounce is reserved for momentum the user created
    requestAnimationFrame(() => animateTo(phone.current ? 0 : 1, { dampingRatio: 1, response: phone.current ? 0.24 : 0.2 }));
  }, [paint, animateTo]);

  useEffect(() => () => { anim.current?.stop(); }, []);

  // ── drag (phones) ──
  const onPointerDown = (e: React.PointerEvent) => {
    if (!phone.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as HTMLElement).closest('button, a, input, textarea, select')) return;
    const live = anim.current ? anim.current.stop().value : pos.current; // grab mid-flight
    anim.current = null;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
    drag.current = { offset: e.clientY - live, tracker: new VelocityTracker() };
    drag.current.tracker.add(e.clientY);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.tracker.add(e.clientY);
    const raw = e.clientY - d.offset;
    paint(raw < 0 ? rubberband(raw, height()) : raw); // resist past the top
  };
  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const v = d.tracker.velocity();
    const h = height();
    const projected = pos.current + project(v);
    if (projected > h * 0.5) {
      haptic();
      animateTo(h, { dampingRatio: 1, response: 0.22, velocity: v }, () => { setMounted(false); onOpenChange(false); });
    } else {
      // springing home after a throw: a touch of bounce
      animateTo(0, { dampingRatio: 0.85, response: 0.24, velocity: v });
    }
  };

  return (
    <D.Root open={mounted} onOpenChange={(v) => { if (!v) onOpenChange(false); }}>
      <D.Portal>
        <D.Overlay ref={overlay} className="fixed inset-0 z-50 bg-black/45 lg:backdrop-blur-[2px]" style={{ opacity: 0 }} />
        <D.Content
          ref={setContent}
          onOpenAutoFocus={(e) => {
            // Start on the first thing to do, never on the close button.
            const first = content.current?.querySelector<HTMLElement>('[data-autofocus]');
            if (first) { e.preventDefault(); first.focus({ preventScroll: true }); }
          }}
          style={{ opacity: 0 }}
          className={cn(
            'fixed z-50 flex flex-col bg-card shadow-float will-change-transform focus:outline-none',
            // phone: bottom sheet
            'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[22px] pb-[env(safe-area-inset-bottom)]',
            // tablet/desktop: centered card
            'md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[90vh] md:w-[calc(100vw-32px)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:pb-0',
            className,
          )}
        >
          {/* grab zone: grabber + header */}
          <div onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} className="touch-none md:touch-auto">
            <div className="flex justify-center pb-1 pt-2.5 md:hidden" aria-hidden><span className="h-[5px] w-9 rounded-full bg-faint/50" /></div>
            <div className="flex items-start gap-3 border-b border-line/70 px-5 pb-4 pt-2 md:px-6 md:py-5">
              {icon && <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600">{icon}</div>}
              <div className="min-w-0 flex-1">
                <D.Title className="headline text-lg">{title}</D.Title>
                {description ? <D.Description className="mt-0.5 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
              </div>
              <D.Close className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-muted transition-colors hover:bg-hover hover:text-ink md:h-8 md:w-8 md:bg-transparent md:rounded-lg" aria-label={tr('Close')}>
                <X className="h-[18px] w-[18px]" />
              </D.Close>
            </div>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 py-5 md:px-6">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line/70 px-6 py-4">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
