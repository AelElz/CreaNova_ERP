'use client';
import { useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { haptic, project, rubberband, spring, VelocityTracker, type SpringHandle } from '@/lib/spring';

const EDGE = 28; // px from the left edge where a back-swipe can start
const SLOP = 10; // hysteresis before committing to a direction

/**
 * iOS-style interactive back gesture for phones: start at the left edge, the page follows the
 * finger 1:1 (the conversation list is revealed underneath), release projects the flick:
 * far/fast enough → slides away and goes back; otherwise springs home. Interruptible.
 */
export function SwipeBack({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();
  const el = useRef<HTMLDivElement>(null);
  const x = useRef(0);
  const anim = useRef<SpringHandle | null>(null);
  const g = useRef<{ startX: number; startY: number; offset: number; engaged: boolean; tracker: VelocityTracker } | null>(null);

  const paint = (v: number) => {
    x.current = v;
    if (!el.current) return;
    const w = el.current.offsetWidth || 1;
    el.current.style.transform = v ? `translate3d(${v}px,0,0)` : '';
    el.current.style.boxShadow = v ? `-12px 0 32px rgb(0 0 0 / ${0.18 * (1 - v / w)})` : '';
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || window.innerWidth >= 768) return;
    const live = anim.current ? anim.current.stop().value : x.current;
    anim.current = null;
    if (live === 0 && e.clientX > EDGE) return;
    g.current = { startX: e.clientX, startY: e.clientY, offset: e.clientX - live, engaged: live !== 0, tracker: new VelocityTracker() };
    g.current.tracker.add(e.clientX);
    if (g.current.engaged) try { el.current?.setPointerCapture(e.pointerId); } catch {}
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s) return;
    if (!s.engaged) {
      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;
      if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx)) { g.current = null; return; } // it's a scroll
      if (dx < SLOP) return;
      s.engaged = true;
      try { el.current?.setPointerCapture(e.pointerId); } catch {}
    }
    s.tracker.add(e.clientX);
    const raw = e.clientX - s.offset;
    paint(raw < 0 ? rubberband(raw, el.current?.offsetWidth ?? 375) : raw);
  };
  const onPointerUp = () => {
    const s = g.current;
    g.current = null;
    if (!s?.engaged) return;
    const w = el.current?.offsetWidth ?? 375;
    const v = s.tracker.velocity();
    if (x.current + project(v) > w * 0.5) {
      haptic();
      anim.current = spring(x.current, w, { dampingRatio: 1, response: 0.28, velocity: v, onUpdate: paint, onComplete: () => router.push(href) });
    } else {
      anim.current = spring(x.current, 0, { dampingRatio: 0.85, response: 0.3, velocity: v, onUpdate: paint });
    }
  };

  return (
    <div ref={el} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      className="h-full bg-canvas will-change-transform" style={{ touchAction: 'pan-y' }}>
      {children}
    </div>
  );
}
