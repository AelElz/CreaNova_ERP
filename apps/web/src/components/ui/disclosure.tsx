import type { ReactNode } from 'react';

/** Content that opens and closes in place. Closed content can't be reached with the keyboard. */
export function Disclosure({ open, children }: { open: boolean; children: ReactNode }) {
  return <div className="disclosure" data-open={open} inert={!open}><div className="min-h-0 overflow-hidden">{children}</div></div>;
}
