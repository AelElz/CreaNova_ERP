'use client';
import { createContext, useContext, useState, useEffect } from 'react';
import { CloudUpload, Download, ExternalLink, FileText, Film, Image as ImageIcon, Loader2, Music, Play, Share2, X } from 'lucide-react';
import * as D from '@radix-ui/react-dialog';
import { assetUrl } from '@/lib/api';
import type { Asset } from '@/lib/types';
import { bytes, duration } from '@/lib/format';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';
import { ShareDialog, type ShareItem } from './share-dialog';

/** Where files are read from: the signed-in API, or a share link on the client page. */
export const AssetUrls = createContext<Pick<typeof assetUrl, 'content' | 'download' | 'thumb'>>(assetUrl);

export const kindIcon = { VIDEO: Film, IMAGE: ImageIcon, AUDIO: Music, DOCUMENT: FileText, OTHER: FileText } as const;

export function AssetThumb({ asset, className, onClick, showMeta = true }: { asset: Asset; className?: string; onClick?: () => void; showMeta?: boolean }) {
  const Icon = kindIcon[asset.kind];
  const [broken, setBroken] = useState(false);
  const assetUrl = useContext(AssetUrls);
  return (
    <button type="button" onClick={onClick} className={cn('group relative block w-full overflow-hidden rounded-2xl bg-surface text-left', className)}>
      {asset.thumbnailKey && !broken ? (
        <img src={assetUrl.thumb(asset.id)} alt={asset.name} loading="lazy" decoding="async" onError={() => setBroken(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-teal-600">
          {asset.status === 'PROCESSING' ? <Loader2 className="h-7 w-7 animate-spin" /> : <Icon className="h-8 w-8" />}
          <span className="line-clamp-2 max-w-full break-all text-center text-xs text-muted">{asset.name}</span>
        </div>
      )}
      {asset.kind === 'VIDEO' && asset.thumbnailKey && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white transition group-hover:scale-110">
            <Play className="ml-0.5 h-5 w-5 fill-white" />
          </span>
        </span>
      )}
      {showMeta && asset.durationSec ? (
        <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[.75rem] font-medium tabular-nums text-white">{duration(asset.durationSec)}</span>
      ) : null}
      {asset.driver === 'GDRIVE' && (
        <span title={tr('Saved in Google Drive')} className="absolute left-2 top-2 rounded-full bg-white/90 p-1 text-teal-600 shadow-sm"><CloudUpload className="h-3 w-3" /></span>
      )}
    </button>
  );
}

/** The small version is there at once; the full picture takes its place when it has arrived. */
function Photo({ small, full, alt }: { small?: string; full: string; alt: string }) {
  const [ready, setReady] = useState(!small);
  useEffect(() => {
    if (ready) return;
    const img = new Image();
    img.onload = () => setReady(true);
    img.src = full;
    return () => { img.onload = null; };
  }, [full, ready]);
  return <img src={ready ? full : small} alt={alt} className={cn('rounded-xl object-contain', ready ? 'max-h-full max-w-full' : 'h-full w-full')} />;
}

/** Full-screen viewer: plays videos and shows photos. Other files (PDFs too: the security headers forbid framing them) offer a download. */
export function AssetViewer({ asset, onClose, canShare = false }: { asset: Asset | null; onClose: () => void; canShare?: boolean }) {
  const assetUrl = useContext(AssetUrls);
  const [share, setShare] = useState<ShareItem | null>(null);
  const action = 'inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20 max-sm:size-10 max-sm:justify-center max-sm:p-0';
  return (
    <>
    <D.Root open={!!asset} onOpenChange={(v) => !v && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 animate-fade-in bg-black/90" />
        <D.Content className="fixed inset-0 z-50 flex flex-col focus:outline-none">
          {asset && (
            <>
              <div className="flex items-center gap-2 px-4 py-4 text-white sm:gap-3 sm:px-5">
                <D.Title className="min-w-0 flex-1 truncate text-base font-medium">{asset.name}</D.Title>
                <D.Description className="sr-only">{tr('File preview')}</D.Description>
                <span className="hidden text-sm text-white/60 sm:block">{bytes(asset.size)}</span>
                {asset.driveUrl && (
                  <a href={asset.driveUrl} target="_blank" rel="noreferrer" aria-label={tr('Open in Drive')} className={action}>
                    <ExternalLink className="h-4 w-4" /> <span className="max-sm:hidden">Drive</span>
                  </a>
                )}
                {canShare && (
                  <button type="button" onClick={() => setShare({ kind: 'asset', id: asset.id, name: asset.name })} aria-label={tr('Share')} className={action}>
                    <Share2 className="h-4 w-4" /> <span className="max-sm:hidden">{tr('Share')}</span>
                  </button>
                )}
                <a href={assetUrl.download(asset.id)} aria-label={tr('Download')} className={action}>
                  <Download className="h-4 w-4" /> <span className="max-sm:hidden">{tr('Download')}</span>
                </a>
                <D.Close className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label={tr('Close')}><X className="h-5 w-5" /></D.Close>
              </div>
              <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
                {asset.kind === 'VIDEO' ? (
                  <video src={assetUrl.content(asset.id)} controls autoPlay playsInline className="max-h-full max-w-full rounded-xl bg-black"
                    poster={asset.thumbnailKey ? assetUrl.thumb(asset.id) : undefined} />
                ) : asset.kind === 'IMAGE' ? (
                  <Photo key={asset.id} small={asset.thumbnailKey ? assetUrl.thumb(asset.id) : undefined} full={assetUrl.content(asset.id)} alt={asset.name} />
                ) : asset.kind === 'AUDIO' ? (
                  <audio src={assetUrl.content(asset.id)} controls autoPlay className="w-full max-w-lg" />
                ) : (
                  <div className="rounded-3xl bg-card p-10 text-center">
                    <FileText className="mx-auto mb-3 h-10 w-10 text-teal-500" />
                    <p className="font-medium">{tr('No preview for this file type')}</p>
                    <a href={assetUrl.download(asset.id)} className="mt-4 inline-flex items-center gap-2 rounded-full bg-teal-500 px-4 py-2 text-sm font-medium text-white">
                      <Download className="h-4 w-4" /> {tr('Download')}
                    </a>
                  </div>
                )}
              </div>
            </>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
    {canShare && <ShareDialog item={share} onClose={() => setShare(null)} />}
    </>
  );
}
