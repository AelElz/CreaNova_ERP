'use client';
import { useRef, useState } from 'react';
import { Download, FileText, Loader2, Pause, Play } from 'lucide-react';
import { assetUrl } from '@/lib/api';
import type { Asset } from '@/lib/types';
import { bytes, duration } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AssetViewer, kindIcon } from '../asset-tile';
import { tr } from '@/lib/i18n';

/** Voice note player: play/pause, progress bar, time. */
export function VoiceNote({ asset, durationHint }: { asset: Asset; durationHint?: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const d = asset.durationSec || durationHint || 0;
  return (
    <div className="flex w-full max-w-[320px] items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
      <button onClick={() => (playing ? ref.current?.pause() : ref.current?.play())} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-500 text-white" aria-label={playing ? tr('Pause voice note') : tr('Play voice note')}>
        {playing ? <Pause className="h-4 w-4 fill-white" /> : <Play className="ml-0.5 h-4 w-4 fill-white" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-6 items-center gap-[2px]" aria-hidden>
          {Array.from({ length: 32 }).map((_, i) => {
            const h = 30 + ((i * 37) % 70);
            const done = d ? i / 32 < t / d : false;
            return <span key={i} className={cn('w-[3px] rounded-full', done ? 'bg-teal-500' : 'bg-line')} style={{ height: `${h}%` }} />;
          })}
        </div>
        <p className="text-[11px] tabular-nums text-muted">{duration(playing || t ? t : d) || '0:00'} · Voice note</p>
      </div>
      <audio ref={ref} src={assetUrl.content(asset.id)} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setT(0); }} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} />
    </div>
  );
}

export function Attachments({ items, voiceDuration }: { items: Asset[]; voiceDuration?: number }) {
  const [viewing, setViewing] = useState<Asset | null>(null);
  if (!items.length) return null;
  const images = items.filter((a) => a.kind === 'IMAGE');
  const videos = items.filter((a) => a.kind === 'VIDEO');
  const audio = items.filter((a) => a.kind === 'AUDIO');
  const files = items.filter((a) => a.kind === 'DOCUMENT' || a.kind === 'OTHER');
  return (
    <div className="mt-1.5 space-y-2">
      {images.length > 0 && (
        <div className={cn('grid max-w-[520px] gap-1.5', images.length === 1 ? 'grid-cols-1' : images.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
          {images.map((a) => (
            <button key={a.id} onClick={() => setViewing(a)} className="group relative overflow-hidden rounded-lg border border-line bg-surface">
              {a.status === 'PROCESSING' && !a.thumbnailKey ? (
                <div className="flex aspect-video items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-teal-500" /></div>
              ) : (
                <img src={images.length === 1 ? assetUrl.content(a.id) : a.thumbnailKey ? assetUrl.thumb(a.id) : assetUrl.content(a.id)} alt={a.name} loading="lazy"
                  className={cn('w-full object-cover transition group-hover:opacity-90', images.length === 1 ? 'max-h-[360px] object-contain' : 'aspect-square')} />
              )}
            </button>
          ))}
        </div>
      )}
      {videos.map((a) => (
        <div key={a.id} className="max-w-[520px] overflow-hidden rounded-lg border border-line bg-black">
          <video src={assetUrl.content(a.id)} poster={a.thumbnailKey ? assetUrl.thumb(a.id) : undefined} controls preload="none" playsInline className="max-h-[360px] w-full" />
        </div>
      ))}
      {audio.map((a) => <VoiceNote key={a.id} asset={a} durationHint={voiceDuration} />)}
      {files.map((a) => {
        const I = kindIcon[a.kind] ?? FileText;
        return (
          <div key={a.id} className="flex max-w-[380px] items-center gap-3 rounded-lg border border-line bg-card px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600"><I className="h-4 w-4" /></span>
            <button onClick={() => setViewing(a)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[13px] font-medium hover:underline">{a.name}</span>
              <span className="block text-[11px] text-muted">{bytes(a.size)}</span>
            </button>
            <a href={assetUrl.download(a.id)} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink" aria-label={tr('Download {name}', { name: a.name })}><Download className="h-4 w-4" /></a>
          </div>
        );
      })}
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
