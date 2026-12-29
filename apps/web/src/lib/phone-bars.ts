'use client';
import { useEffect } from 'react';

/**
 * The phone bars step aside while you read down and return on the way up. This writes straight to
 * <html data-tucked data-scrolled> (globals.css does the rest): scrolling never re-renders the app.
 */
export function usePhoneBars(pathname: string) {
  useEffect(() => {
    const root = document.documentElement;
    let turn = window.scrollY;
    const set = (name: 'tucked' | 'scrolled', on: boolean) => { if ((root.dataset[name] === 'true') !== on) root.dataset[name] = String(on); };
    const onScroll = () => {
      // stay inside the page: a phone's bounce at either end is not a change of direction
      const y = Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight));
      set('scrolled', y > 4);
      if (y < 72) set('tucked', false);
      else if (Math.abs(y - turn) < 8) return;
      else set('tucked', y > turn);
      turn = y;
    };
    set('tucked', false);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);
}

/** Phones get short CSS animations: snapshot transitions make the next tap wait until they are over. */
export const smallScreen = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;
