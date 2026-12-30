'use client';
import { forwardRef, useEffect, useState, type InputHTMLAttributes } from 'react';
import { ArrowBigUpDash } from 'lucide-react';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';
import { Input } from './input';

/** Follows the Caps Lock key. The browser only tells us with a key press or a click, so we listen to both. */
function useCapsLock() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // Autofill can send key events without getModifierState, hence the check.
    const read = (e: KeyboardEvent | MouseEvent) => setOn(e.getModifierState?.('CapsLock') ?? false);
    const events = ['keydown', 'keyup', 'mousedown'] as const;
    events.forEach((name) => window.addEventListener(name, read));
    return () => events.forEach((name) => window.removeEventListener(name, read));
  }, []);
  return on;
}

/** Password field with an icon on the right while Caps Lock is on. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>>(function PasswordInput({ className, onFocus, onBlur, ...props }, ref) {
  const [focused, setFocused] = useState(false);
  const capsLock = useCapsLock() && focused;
  return (
    <span className="relative block">
      <Input
        {...props}
        ref={ref}
        type="password"
        className={cn(className, 'pr-11')}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      />
      <span role="status" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-teal-600">
        {capsLock && <><ArrowBigUpDash aria-hidden className="h-5 w-5" /><span className="sr-only">{tr('Caps Lock is on')}</span></>}
      </span>
    </span>
  );
});
