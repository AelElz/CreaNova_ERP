'use client';
import { Keyboard } from 'lucide-react';
import { SHORTCUTS } from '@/lib/shortcuts';
import { Dialog } from './ui/dialog';
import { tr } from '@/lib/i18n';

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const groups = Array.from(new Set(SHORTCUTS.map((s) => s.group)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('Keyboard shortcuts')} description={tr('Move around the hub without the mouse.')} icon={<Keyboard className="h-[18px] w-[18px]" />}>
      <div className="grid gap-6 sm:grid-cols-2">
        {groups.map((g) => (
          <div key={g}>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{tr(g)}</p>
            <ul className="space-y-1.5">
              {SHORTCUTS.filter((s) => s.group === g).map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="text-ink-2">{tr(s.label)}</span>
                  <span className="flex shrink-0 gap-1">{s.keys.split(' ').map((k, i) => (k === 'then' ? <span key={i} className="text-[11px] text-faint">{tr('then')}</span> : <kbd key={i} className="kbd">{k}</kbd>))}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
