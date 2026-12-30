'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

/**
 * Notifications on this device while the hub is closed.
 *  - install: iPhone and iPad only allow them once the hub is on the Home Screen
 *  - denied:  refused in the browser; only its own settings can undo that
 */
export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';
const KEY = ['push'];

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const appleTouch = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;

const bytes = (base64url: string) => Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sameKey = (sub: PushSubscription, key: string) => {
  const used = sub.options.applicationServerKey;
  return !used || String(new Uint8Array(used)) === String(bytes(key));
};

async function check(): Promise<{ state: PushState; publicKey?: string }> {
  const { publicKey } = await api<{ publicKey: string | null }>('/notifications/push');
  if (!publicKey) return { state: 'unsupported' };
  if (!supported()) return { state: appleTouch() && !installed() ? 'install' : 'unsupported' };
  if (Notification.permission === 'denied') return { state: 'denied' };
  const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return { state: 'off', publicKey };
  // Tell the server this device is still in use. It may answer no: someone else accepted here, or it was removed.
  const { on } = sameKey(sub, publicKey) ? await api<{ on: boolean }>('/notifications/push/devices', { method: 'POST', json: sub.toJSON() }) : { on: false };
  if (!on) await sub.unsubscribe();
  return { state: on ? 'on' : 'off', publicKey };
}

/** Stops notifications on this device. Also called when signing out, so the next person gets none of yours. */
export async function forgetThisDevice() {
  if (!supported()) return;
  const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
  if (sub) {
    await api('/notifications/push/devices/remove', { method: 'POST', json: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe();
  }
  await navigator.clearAppBadge?.();
}

export function usePush() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: check, retry: false, staleTime: Infinity });
  const publicKey = q.data?.publicKey;
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  /** Takes the browser's permission question, asked straight from a click. Answers whether it is on now. */
  const turnOn = useMutation({
    mutationFn: async (answer: Promise<NotificationPermission>) => {
      if ((await answer) !== 'granted' || !publicKey) return false;
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
      try {
        await api('/notifications/push/devices', { method: 'POST', json: { ...sub.toJSON(), accept: true } });
      } catch (e) {
        await sub.unsubscribe();
        throw e;
      }
      return true;
    },
    onSettled: refresh,
  });
  const turnOff = useMutation({ mutationFn: forgetThisDevice, onSettled: refresh });
  return { state: q.data?.state, turnOn, turnOff };
}
