'use client';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { useSocketCtx } from '@/lib/socket';
import { tr } from '@/lib/i18n';

/**
 * Tells people when the hub can't be reached instead of letting the page quietly freeze:
 * - device offline → "You're offline" (nothing will save until it's back)
 * - live link to the hub lost → "Reconnecting…" (chat and live updates paused)
 * When it comes back, everything on screen refreshes and a short "Back online" note confirms it.
 */
export function ConnectionBanner() {
  const qc = useQueryClient();
  const { connected } = useSocketCtx();
  const [offline, setOffline] = useState(false);
  const [liveLost, setLiveLost] = useState(false);
  const everConnected = useRef(false);
  const wasDown = useRef(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const down = () => setOffline(true);
    const up = () => setOffline(false);
    window.addEventListener('offline', down);
    window.addEventListener('online', up);
    return () => {
      window.removeEventListener('offline', down);
      window.removeEventListener('online', up);
    };
  }, []);

  // Only flag the live link after it worked once and has stayed down a few seconds (no flicker on brief blips).
  useEffect(() => {
    if (connected) {
      everConnected.current = true;
      setLiveLost(false);
      return;
    }
    if (!everConnected.current) return;
    const t = setTimeout(() => setLiveLost(true), 4000);
    return () => clearTimeout(t);
  }, [connected]);

  const down = offline || liveLost;
  useEffect(() => {
    if (down) {
      wasDown.current = true;
      return;
    }
    if (!wasDown.current) return;
    wasDown.current = false;
    qc.invalidateQueries();
    toast.success(tr('Back online — everything is up to date'));
  }, [down, qc]);

  if (!down) return null;
  return (
    <div role="status" aria-live="polite"
      className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-50 mx-auto flex w-fit max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-2xl bg-ink py-2 pl-3 pr-4 text-[13px] text-canvas shadow-float animate-fade-up lg:top-4">
      {offline ? (
        <>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500 text-white"><WifiOff className="h-3.5 w-3.5" /></span>
          <span><span className="font-semibold">{tr('You’re offline.')}</span> <span className="opacity-75">{tr('Changes won’t save until you reconnect — uploads resume on their own.')}</span></span>
        </>
      ) : (
        <>
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-teal-400" />
          <span><span className="font-semibold">{tr('Reconnecting to the hub…')}</span> <span className="opacity-75">{tr('Chat and live updates are paused.')}</span></span>
        </>
      )}
    </div>
  );
}
