'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { usePush } from '@/lib/push';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Card, SectionTitle } from './ui/misc';

const LATER = 'cnh-push-later';

function useTurnOn() {
  const { turnOn } = usePush();
  return {
    pending: turnOn.isPending,
    // The browser's own question has to come straight from the click, so it is asked here.
    ask: (done?: () => void) => turnOn.mutate(Notification.requestPermission(), {
      onSuccess: (on) => { if (on) toast.success(tr('Notifications are on for this device')); else toast(tr('Notifications stay off. You can turn them on in Settings.')); },
      onError: (e) => { toast.error(friendlyError(e)); },
      onSettled: done,
    }),
  };
}

/** Asked once on each device after signing in. Saying no is fine; Settings has the same switch. */
export function PushPrompt() {
  const { state } = usePush();
  const { ask, pending } = useTurnOn();
  const [answered, setAnswered] = useState(() => { try { return localStorage.getItem(LATER) === '1'; } catch { return false; } });
  const close = () => { setAnswered(true); try { localStorage.setItem(LATER, '1'); } catch {} };
  return (
    <Dialog open={state === 'off' && !answered} onOpenChange={(open) => { if (!open) close(); }} icon={<BellRing className="h-5 w-5" />}
      title={tr('Get notifications on this device?')} description={tr('Messages, calls, reviews and tasks, even when the hub is closed.')}>
      <ul className="list-disc space-y-1.5 pl-5 text-base text-ink-2">
        <li>{tr('A notification says who did what, and can name a file, task, project or chat. It never shows the text of a message.')}</li>
        <li>{tr('It travels encrypted through Apple, Google, Mozilla or Microsoft, depending on your device.')}</li>
        <li>{tr('We store this device’s notification address until you turn this off or sign out.')}</li>
      </ul>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
        <Button size="lg" loading={pending} onClick={() => ask(close)} className="justify-center">{tr('Accept and turn on')}</Button>
        <Button size="lg" variant="outline" disabled={pending} onClick={close} className="justify-center">{tr('Not now')}</Button>
      </div>
    </Dialog>
  );
}

const HINTS = {
  on: 'This device gets messages, calls, reviews and tasks, even when the hub is closed.',
  off: 'Turn this on to get messages, calls, reviews and tasks on this device, even when the hub is closed.',
  denied: 'Notifications are blocked for the hub. Allow them in your phone or browser settings, then come back here.',
  install: 'On iPhone and iPad, first add the hub to your Home Screen: in Safari, tap Share, then “Add to Home Screen”. Open it from there and come back to this page.',
  unsupported: 'Notifications are not available on this device or browser.',
} as const;

export function PushSettings() {
  const { state, turnOff } = usePush();
  const { ask, pending } = useTurnOn();
  const [testing, setTesting] = useState(false);
  const on = state === 'on';
  const busy = pending || turnOff.isPending;

  async function test() {
    setTesting(true);
    try {
      const { sent } = await api<{ sent: number }>('/notifications/push/test', { method: 'POST' });
      if (sent) toast.success(tr('Test sent')); else toast.error(tr('The test could not be delivered. Turn notifications off and on again.'));
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card className="p-6 lg:col-span-2">
      <SectionTitle icon={<BellRing />}>{tr('Notifications on this device')}</SectionTitle>
      <div className="flex items-center gap-4">
        <p className="min-w-0 flex-1 text-base text-ink-2">{state && tr(HINTS[state])}</p>
        {(on || state === 'off') && (
          <button type="button" role="switch" aria-checked={on} aria-label={tr('Notifications on this device')} disabled={busy}
            onClick={() => (on ? turnOff.mutate() : ask())}
            className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60', on ? 'bg-teal-500' : 'bg-faint/50')}>
            <span className={cn('absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
          </button>
        )}
      </div>
      {on && <Button variant="outline" size="sm" loading={testing} onClick={test} className="mt-4">{tr('Send a test')}</Button>}
      <p className="mt-4 text-sm text-muted">{tr('A notification says who did what, and can name a file, task, project or chat. It never shows the text of a message.')}</p>
    </Card>
  );
}

/** Opens what a tapped notification points at, and keeps the number on the app icon right. */
export function usePushLinks(unread: number, onOpen: () => void) {
  const router = useRouter();
  const opening = useRef(onOpen);
  opening.current = onOpen;
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const link = e.data?.type === 'open-link' ? e.data.link : null;
      if (typeof link === 'string' && /^\/(?![/\\])/.test(link)) { opening.current(); router.push(link); }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [router]);
  useEffect(() => { void navigator.setAppBadge?.(unread).catch(() => undefined); }, [unread]);
}
