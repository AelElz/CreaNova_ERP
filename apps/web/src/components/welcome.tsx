'use client';
import { useCallback, useEffect, useState } from 'react';
import * as D from '@radix-ui/react-dialog';
import { ArrowRight } from 'lucide-react';
import { useMe } from '@/lib/session';
import { PushPrompt } from './push-notifications';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';

const KEY = 'cnh-welcome';
/** Called when someone signs in: the app greets them once it opens. */
export function welcomeNext(first: boolean) {
  try { sessionStorage.setItem(KEY, first ? 'first' : 'back'); } catch {}
}

/** Right after signing in: a short hello that leaves by itself, or a small celebration for a new account. */
export function Welcome() {
  const me = useMe();
  const [kind, setKind] = useState(() => { try { return sessionStorage.getItem(KEY); } catch { return null; } });
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback(() => setLeaving(true), []);
  const first = kind === 'first';

  useEffect(() => { try { sessionStorage.removeItem(KEY); } catch {} }, []);
  useEffect(() => {
    if (kind !== 'back') return;
    const t = setTimeout(leave, 800);
    return () => clearTimeout(t);
  }, [kind, leave]);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setKind(null), 220);
    return () => clearTimeout(t);
  }, [leaving]);

  if (!kind) return <PushPrompt />; // one thing at a time: ask about notifications after the hello
  const name = me.name.split(' ')[0];
  return (
    <D.Root open onOpenChange={leave}>
      <D.Portal>
        <D.Content onClick={first ? undefined : leave}
          className={cn('brand-gradient fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden px-6 text-center text-white transition-[opacity,scale] duration-[220ms] ease-out focus:outline-none', leaving && 'pointer-events-none scale-105 opacity-0')}>
          {first && <Confetti />}
          <span className="welcome-pop relative grid h-24 w-24 place-items-center rounded-[28px] bg-white/15 shadow-float ring-1 ring-white/30">
            <img src="/logo-white.svg" alt="" className="h-14 w-14" />
            {first && (
              <span className="welcome-pop absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full bg-white text-[#1f8f97] [animation-delay:.35s]">
                <svg viewBox="0 0 16 16" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path className="check-draw" style={{ animationDelay: '.6s' }} d="m3.5 8.5 3 3 6-7" /></svg>
              </span>
            )}
          </span>
          <D.Title className="headline welcome-rise mt-7 text-[32px] leading-tight md:text-[40px]">{first ? tr('Welcome to CreaNova, {name}!', { name }) : tr('Welcome back, {name}', { name })}</D.Title>
          <D.Description className={cn('welcome-rise mt-2 max-w-sm text-base text-white/85 [animation-delay:.2s]', !first && 'sr-only')}>{first ? tr('Your account is ready. We’re happy to have you on the team.') : tr('Opening your studio')}</D.Description>
          {first && (
            <button type="button" onClick={leave} className="welcome-rise mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-semibold text-[#14646b] shadow-float transition-transform [animation-delay:.35s] active:scale-95">
              {tr('Let’s go')} <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

const colors = ['#ffffff', '#ffd166', '#ff9f6b', '#9ff0e6'];
function Confetti() {
  return (
    <span aria-hidden className="welcome-confetti pointer-events-none absolute inset-0">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37 + 5) % 100}%`, background: colors[i % 4], width: 6 + (i % 3) * 2, animationDelay: `${(i % 9) * 0.12}s`, animationDuration: `${2.4 + (i % 5) * 0.35}s` }} />
      ))}
    </span>
  );
}
