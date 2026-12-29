'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';

/** Someone who was away this long gets a "Hello" on Today. */
const AWAY_DAYS = 3;
const HOUR = 3_600_000;
const listeners = new Set<() => void>();
const key = (userId: string) => `cnh-away-${userId}`;

function write(userId: string, days: number) {
  try {
    if (days) sessionStorage.setItem(key(userId), `${new Date().toDateString()}|${days}`);
    else sessionStorage.removeItem(key(userId));
  } catch {}
  listeners.forEach((l) => l());
}
function read(userId: string) {
  try {
    const [day, days] = (sessionStorage.getItem(key(userId)) ?? '').split('|');
    return day === new Date().toDateString() ? Number(days) : 0; // yesterday's hello is old news
  } catch { return 0; }
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Tells the server the app is open: now, when it comes back to the front, and every hour it stays there. */
export function useSeen(userId: string) {
  useEffect(() => {
    let last = 0;
    const ping = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < HOUR - 5000) return;
      const before = last;
      last = Date.now();
      api<{ awayDays: number }>('/auth/seen', { method: 'POST' })
        .then(({ awayDays }) => { if (awayDays >= AWAY_DAYS) write(userId, awayDays); })
        .catch(() => { last = before; });
    };
    ping();
    const timer = setInterval(ping, HOUR);
    document.addEventListener('visibilitychange', ping);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', ping); };
  }, [userId]);
}

/** Days away to mention on Today (0 = nothing to say), and how to put the message away. */
export function useAway(userId: string): [number, () => void] {
  const days = useSyncExternalStore(subscribe, () => read(userId), () => 0);
  return [days, () => write(userId, 0)];
}
