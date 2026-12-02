'use client';
import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, RotateCw, UploadCloud, WifiOff, X, XCircle } from 'lucide-react';
import { useUploads } from '@/lib/uploads';
import { bytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { fileIcon } from './dropzone';
import { plural, tr } from '@/lib/i18n';

/** Google-Drive-style tray, bottom-right, visible while files upload. */
export function UploadTray() {
  const { items, cancel, retry, clearFinished } = useUploads();
  const [open, setOpen] = useState(true);
  if (!items.length) return null;
  const active = items.filter((i) => ['queued', 'uploading', 'retrying'].includes(i.status));
  const done = items.filter((i) => i.status === 'done').length;
  const total = items.reduce((s, i) => s + i.file.size, 0);
  const sent = items.reduce((s, i) => s + (i.file.size * i.progress) / 100, 0);
  const pct = total ? Math.round((sent / total) * 100) : 0;

  return (
    <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-3 z-40 w-[min(380px,calc(100vw-24px))] lg:bottom-4 lg:right-4 overflow-hidden rounded-3xl border border-line/70 bg-card shadow-float animate-fade-up">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600"><UploadCloud className="h-[18px] w-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{active.length ? `${plural(active.length, 'Uploading {n} file', 'Uploading {n} files')} · ${pct}%` : plural(done, '{n} upload complete', '{n} uploads complete')}</p>
          <p className="text-xs text-muted">{tr('{a} of {b}', { a: bytes(sent), b: bytes(total) })}{active.length ? tr(' — you can keep working') : ''}</p>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label={open ? tr('Collapse') : tr('Expand')}>
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
        {!active.length && <button onClick={clearFinished} className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label={tr('Close')}><X className="h-4 w-4" /></button>}
      </div>
      {active.length > 0 && <div className="h-1 bg-teal-50"><div className="h-full bg-teal-500 transition-all" style={{ width: `${pct}%` }} /></div>}
      {open && (
        <ul className="max-h-72 divide-y divide-line/60 overflow-y-auto">
          {items.map((i) => {
            const Icon = fileIcon(i.file.type);
            return (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2.5">
                <Icon className="h-4 w-4 shrink-0 text-teal-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{i.file.name}</p>
                  <p className={cn('truncate text-xs', i.status === 'error' ? 'text-red-500' : i.status === 'retrying' ? 'text-orange-500' : 'text-muted')}>
                    {i.status === 'retrying' && <WifiOff className="mr-1 inline h-3 w-3" />}
                    {i.status === 'done' ? `${tr('Done')} · ${i.target.label}` : i.status === 'error' ? i.error : i.status === 'cancelled' ? tr('Cancelled') : i.status === 'queued' ? `${tr('Waiting')} · ${i.target.label}` : i.error ?? `${i.progress}% · ${bytes(i.file.size)}`}
                  </p>
                  {['uploading', 'retrying'].includes(i.status) && (
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-teal-50"><div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${i.progress}%` }} /></div>
                  )}
                </div>
                {i.status === 'done' && <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                {i.status === 'error' && (
                  <button onClick={() => retry(i.id)} className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label={tr('Retry')}><RotateCw className="h-4 w-4" /></button>
                )}
                {['queued', 'uploading', 'retrying'].includes(i.status) && (
                  <button onClick={() => cancel(i.id)} className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label={tr('Cancel')}><XCircle className="h-4 w-4" /></button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
