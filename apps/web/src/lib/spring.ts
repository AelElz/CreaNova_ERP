/**
 * Fluid-interface toolkit, after Apple's "Designing Fluid Interfaces" (WWDC 2018).
 *
 *  - spring(): an interruptible, velocity-aware spring described with Apple's two designer
 *    parameters — dampingRatio (1 = no overshoot) and response (seconds) — instead of
 *    mass/stiffness/damping. It always starts from the *current* value and velocity, so a
 *    moving element can be grabbed and redirected at any instant.
 *  - project(): where a flick will come to rest (Apple's sample-code projection).
 *  - rubberband(): progressive resistance past a boundary.
 *  - VelocityTracker: release velocity from the last ~100 ms of pointer samples.
 */

export type SpringHandle = { stop: () => { value: number; velocity: number }; readonly value: number; readonly velocity: number };

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function spring(
  from: number,
  to: number,
  { dampingRatio = 1, response = 0.35, velocity = 0, onUpdate, onComplete }: {
    dampingRatio?: number; response?: number; velocity?: number; onUpdate: (v: number) => void; onComplete?: () => void;
  },
): SpringHandle {
  // Apple's mapping (mass = 1): stiffness = (2π / response)², damping = 4π·ζ / response
  const k = Math.pow((2 * Math.PI) / response, 2);
  const c = (4 * Math.PI * dampingRatio) / response;
  let x = from;
  let v = velocity;
  let raf = 0;
  let last = 0;
  let done = false;

  const finish = () => {
    done = true;
    x = to;
    v = 0;
    onUpdate(to);
    onComplete?.();
  };

  if (reducedMotion() || from === to && velocity === 0) {
    // no vestibular motion: jump to the end on the next frame
    raf = requestAnimationFrame(finish);
  } else {
    const step = (t: number) => {
      if (done) return;
      // follow the wall clock (a dropped frame must not slow the motion down);
      // after a long pause (tab hidden) just land on the target
      const dt = last ? (t - last) / 1000 : 1 / 60;
      last = t;
      if (dt > 0.3) { finish(); return; }
      // semi-implicit Euler in small sub-steps keeps stiff springs stable
      const n = Math.ceil(dt / (1 / 240));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const a = -k * (x - to) - c * v;
        v += a * h;
        x += v * h;
      }
      onUpdate(x);
      if (Math.abs(x - to) < 0.3 && Math.abs(v) < 4) finish();
      else raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  return {
    stop() {
      cancelAnimationFrame(raf);
      done = true;
      return { value: x, velocity: v };
    },
    get value() { return x; },
    get velocity() { return v; },
  };
}

/** Resting distance of a flick. decelerationRate ≈ 0.998 normal, 0.99 snappier. */
export function project(initialVelocity: number, decelerationRate = 0.998) {
  return ((initialVelocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** The further past the bound, the less the element follows. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export class VelocityTracker {
  private samples: { t: number; v: number }[] = [];
  reset() { this.samples = []; }
  add(value: number) {
    const t = performance.now();
    this.samples.push({ t, v: value });
    while (this.samples.length > 2 && t - this.samples[0].t > 100) this.samples.shift();
  }
  /** px per second */
  velocity() {
    if (this.samples.length < 2) return 0;
    const a = this.samples[0];
    const b = this.samples[this.samples.length - 1];
    const dt = (b.t - a.t) / 1000;
    return dt > 0 ? (b.v - a.v) / dt : 0;
  }
}

/** Light haptic tick (Android/Chrome; ignored elsewhere). Use only for real commits/snaps. */
export const haptic = (ms = 8) => { try { navigator.vibrate?.(ms); } catch {} };
