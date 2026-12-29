'use client';
import { useEffect } from 'react';

const TAIL = 95; // ms: how long the page keeps gliding after a wheel step

/** The closest thing under the pointer that can still scroll in this direction. */
function scrollerFor(start: EventTarget | null, dy: number): HTMLElement | null {
  for (let el = start instanceof Element ? start : null; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight) continue;
    const s = getComputedStyle(el);
    if (!/auto|scroll/.test(s.overflowY)) continue;
    if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return el as HTMLElement;
    if (s.overscrollBehaviorY !== 'auto') return null;
  }
  // A dialog is open: the page behind it stays still.
  return document.body.hasAttribute('data-scroll-locked') ? null : (document.scrollingElement as HTMLElement);
}

/**
 * A mouse wheel moves in hard steps; this turns each step into a short glide. Only for a real wheel:
 * fingers and trackpads already have their own momentum, and Macs smooth the wheel themselves.
 */
export function useSmoothWheel() {
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform) || !matchMedia('(pointer: fine)').matches) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let el: HTMLElement | null = null;
    let pos = 0, target = 0, frame = 0, last = 0;
    const stop = () => { cancelAnimationFrame(frame); frame = 0; el = null; };
    const step = (now: number) => {
      if (!el) return;
      if (Math.abs(el.scrollTop - pos) > 2) return stop(); // something else moved it: let go
      // (a frame's clock can start just before the wheel event that asked for it, hence max 0)
      pos += (target - pos) * (1 - Math.exp(-Math.max(0, Math.min(now - last, 50)) / TAIL));
      last = now;
      const done = Math.abs(target - pos) < 0.5;
      if (done) pos = target;
      el.scrollTo({ top: pos, behavior: 'instant' });
      if (done) stop(); else frame = requestAnimationFrame(step);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY || still.matches) return;
      const wheel = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && ((e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 1) % 120 === 0);
      if (!wheel) return stop();
      const next = scrollerFor(e.target, e.deltaY);
      if (!next) return stop();
      e.preventDefault();
      if (next !== el || Math.sign(e.deltaY) !== Math.sign(target - pos)) {
        cancelAnimationFrame(frame);
        frame = 0; el = next; pos = target = next.scrollTop;
      }
      target = Math.max(0, Math.min(next.scrollHeight - next.clientHeight, target + e.deltaY * (e.deltaMode === 1 ? 33 : 1)));
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerdown', stop, { passive: true });
    window.addEventListener('keydown', stop);
    return () => { stop(); window.removeEventListener('wheel', onWheel); window.removeEventListener('pointerdown', stop); window.removeEventListener('keydown', stop); };
  }, []);
}
