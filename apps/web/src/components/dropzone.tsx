'use client';
import { useRef, useState } from 'react';
import { FileText, Film, Image as ImageIcon, Music, UploadCloud, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { bytes } from '@/lib/format';
import { tr } from '@/lib/i18n';

export function fileIcon(type: string) {
  if (type.startsWith('video/')) return Film;
  if (type.startsWith('image/')) return ImageIcon;
  if (type.startsWith('audio/')) return Music;
  return FileText;
}

export function Dropzone({ files, onChange, compact }: { files: File[]; onChange: (f: File[]) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const add = (list: FileList | null) => list && onChange([...files, ...Array.from(list)]);

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        data-autofocus
        onClick={() => input.current?.click()}
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); input.current?.click(); } }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed text-center transition',
          // Once files are in, this is only for adding more.
          files.length ? 'gap-2 px-4 py-3' : cn('flex-col', compact ? 'px-4 py-6' : 'px-6 py-10'),
          over ? 'border-teal-500 bg-teal-50' : 'border-line bg-surface/60 hover:border-teal-300 hover:bg-teal-50/50',
        )}
      >
        {files.length ? <><UploadCloud className="h-4 w-4 text-teal-600" /><p className="text-sm font-medium">{tr('Add more files')}</p></> : <>
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-card text-teal-500 shadow-card">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-base font-semibold">{tr('Drop videos, photos or documents')}</p>
          <p className="mt-0.5 text-sm text-muted">{tr('or click to browse — up to 50 files')}</p>
        </>}
        <input ref={input} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
          {files.map((f, i) => {
            const Icon = fileIcon(f.type);
            return (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2 text-sm">
                <Icon className="h-4 w-4 shrink-0 text-teal-600" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-xs text-muted">{bytes(f.size)}</span>
                <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="rounded-full p-1 text-muted hover:bg-card hover:text-ink" aria-label={tr('Remove')}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-teal-50">
      <div className="h-full rounded-full bg-gradient-to-r from-teal-400 to-teal-600 transition-all" style={{ width: `${value}%` }} />
    </div>
  );
}
