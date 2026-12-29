'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Download, Folder as FolderIcon, FolderOpen, Link2Off } from 'lucide-react';
import { api, ApiError, sharedAssetUrl } from '@/lib/api';
import type { Asset } from '@/lib/types';
import { bytes } from '@/lib/format';
import { plural, useT } from '@/lib/i18n';
import { AssetThumb, AssetUrls, AssetViewer } from '@/components/asset-tile';
import { Card, Empty, ErrorState, Spinner } from '@/components/ui/misc';

type SharedView = {
  by: string;
  name: string;
  path: { id: string; name: string }[];
  folders: { id: string; name: string; _count: { assets: number; children: number } }[];
  assets: Asset[];
};

export default function SharedPage() {
  return <Suspense><Shared /></Suspense>;
}

/** What a client sees when they open a link: the files, a preview, a download. No account, no menus. */
function Shared() {
  const t = useT();
  const { token } = useParams<{ token: string }>();
  const folder = useSearchParams().get('folder') ?? '';
  const [viewing, setViewing] = useState<Asset | null>(null);
  const urls = useMemo(() => sharedAssetUrl(token), [token]);
  const view = useQuery({
    queryKey: ['shared', token, folder],
    queryFn: () => api<SharedView>(`/shared/${encodeURIComponent(token)}${folder ? `?folder=${encodeURIComponent(folder)}` : ''}`),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const data = view.data;
  const gone = view.error instanceof ApiError && view.error.status === 404;

  return (
    <AssetUrls.Provider value={urls}>
      <main className="min-h-svh bg-canvas">
        <title>{`${data?.name ?? t('Shared files')} · CreaNova`}</title>
        <header className="safe-top border-b border-line/60">
          <div className="mx-auto flex max-w-[1120px] items-center gap-2.5 px-4 py-3 md:px-8">
            <img src="/logo.svg" alt="" className="h-8 w-8" />
            <span className="font-semibold tracking-tight">CreaNova</span>
          </div>
        </header>
        <div className="mx-auto max-w-[1120px] px-4 py-6 md:px-8 md:py-10">
          {view.isLoading ? <div className="flex justify-center py-24"><Spinner /></div>
            : gone ? <Empty icon={<Link2Off />} title={t('This link doesn’t work any more')} text={t('Access was removed, or the link is incomplete. Ask the person who sent it for a new one.')} />
            : !data ? <ErrorState what={t('these files')} error={view.error} retry={() => view.refetch()} homeLink={false} />
            : (
              <>
                {data.path.length > 1 && (
                  <nav aria-label={t('Folders')} className="mb-3 flex flex-wrap items-center gap-1 text-sm">
                    {data.path.map((p, i) => (
                      <span key={p.id} className="flex min-w-0 items-center gap-1">
                        {i > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-faint" />}
                        <Link href={i ? `/s/${token}?folder=${p.id}` : `/s/${token}`} className="truncate rounded-lg px-1.5 py-1 font-medium hover:bg-surface">{p.name}</Link>
                      </span>
                    ))}
                  </nav>
                )}
                <h1 className="headline break-words text-[28px]">{data.name}</h1>
                <p className="mb-6 mt-1 text-sm text-muted">{t('Shared by {name}', { name: data.by })}</p>

                {data.folders.length > 0 && (
                  <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {data.folders.map((f) => (
                      <Card key={f.id} className="transition hover:shadow-float">
                        <Link href={`/s/${token}?folder=${f.id}`} className="flex items-center gap-3 p-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-500"><FolderIcon className="h-5 w-5 fill-teal-500/20" /></span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold">{f.name}</span>
                            <span className="block text-xs text-muted">{plural(f._count.assets, '{n} file', '{n} files')}</span>
                          </span>
                        </Link>
                      </Card>
                    ))}
                  </div>
                )}
                {!data.folders.length && !data.assets.length && <Empty icon={<FolderOpen />} title={t('This folder is empty')} />}
                <div className={data.path.length ? 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4' : 'max-w-2xl'}>
                  {data.assets.map((a) => (
                    <div key={a.id}>
                      <AssetThumb asset={a} onClick={() => setViewing(a)} className={data.path.length ? 'aspect-square' : 'aspect-video'} />
                      <div className="mt-2 flex items-start gap-1">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{a.name}</p>
                          <p className="text-xs text-muted">{bytes(a.size)}</p>
                        </div>
                        <a href={urls.download(a.id)} aria-label={t('Download {name}', { name: a.name })} title={t('Download')}
                          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-teal-600 hover:bg-hover max-md:size-11"><Download className="h-[18px] w-[18px]" /></a>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
        </div>
      </main>
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
    </AssetUrls.Provider>
  );
}
