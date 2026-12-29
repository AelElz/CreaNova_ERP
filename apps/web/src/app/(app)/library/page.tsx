'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronRight, Download, ExternalLink, Eye, Folder as FolderIcon, FolderPlus, LayoutGrid, List, MoreHorizontal, Pencil, Search, Share2, ShieldCheck, Trash2, UploadCloud, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, assetUrl, friendlyError } from '@/lib/api';
import { useUploads } from '@/lib/uploads';
import { useConfirm } from '@/components/confirm';
import type { Asset, AssetKind, Folder, LibraryView } from '@/lib/types';
import { bytes, dateLabel, timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { Card, Empty, GridSkeleton, PageHeader, Spinner, ErrorState } from '@/components/ui/misc';
import { AssetThumb, AssetViewer, kindIcon } from '@/components/asset-tile';
import { DataTable } from '@/components/data-table';
import { Dropzone } from '@/components/dropzone';
import { canShareFile, ShareDialog, type ShareItem } from '@/components/share-dialog';
import { plural, tr } from '@/lib/i18n';

export default function LibraryPage() {
  return <Suspense fallback={<div className="flex justify-center py-16"><Spinner /></div>}><Library /></Suspense>;
}

function Library() {
  const me = useMe();
  const qc = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const folderId = params.get('folder') ?? '';
  const ownerId = params.get('owner') ?? '';
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [q, setQ] = useState('');
  const [viewing, setViewing] = useState<Asset | null>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [rename, setRename] = useState<{ kind: 'folder' | 'asset'; id: string; name: string } | null>(null);
  const [share, setShare] = useState<ShareItem | null>(null);
  const confirm = useConfirm();
  useEffect(() => { if (params.get('upload')) setUploading(true); }, [params]);

  const qs = new URLSearchParams({ ...(folderId && { folderId }), ...(ownerId && { ownerId }), ...(q && { q }) }).toString();
  const lib = useQuery({ queryKey: ['library', qs], queryFn: () => api<LibraryView>(`/library?${qs}`) });
  const readOnly = !!ownerId && ownerId !== me.id;
  const shares = useQuery({ queryKey: ['shares', 'overview'], queryFn: () => api<{ withMe: { id: string; url: string; name: string; kind: AssetKind | null; by: string }[]; mine: string[] }>('/shares/overview') });
  const isShared = (id: string) => !!shares.data?.mine.includes(id);
  const href = (f?: string) => `/library?${new URLSearchParams({ ...(f && { folder: f }), ...(ownerId && { owner: ownerId }) })}`;
  const refresh = () => qc.invalidateQueries({ queryKey: ['library'] });

  const delFolder = useMutation({
    mutationFn: (f: Folder) => api<{ deletedFiles: number }>(`/library/folders/${f.id}`, { method: 'DELETE' }),
    onSuccess: (r) => { refresh(); toast.success(plural(r.deletedFiles, 'Folder deleted ({n} file)', 'Folder deleted ({n} files)')); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const delAsset = useMutation({
    mutationFn: (a: Asset) => api(`/library/assets/${a.id}`, { method: 'DELETE' }),
    onSuccess: () => { refresh(); toast.success(tr('File deleted')); },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const assetMenu = (a: Asset) => (
    <Menu trigger={<button onClick={(e) => e.stopPropagation()} className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label={tr('File actions')}><MoreHorizontal className="h-4 w-4" /></button>}>
      <MenuItem icon={<Eye />} onSelect={() => setViewing(a)}>{tr('Open')}</MenuItem>
      <MenuItem icon={<Download />} onSelect={() => (window.location.href = assetUrl.download(a.id))}>{tr('Download')}</MenuItem>
      {a.driveUrl && <MenuItem icon={<ExternalLink />} onSelect={() => window.open(a.driveUrl!, '_blank')}>{tr('Open in Drive')}</MenuItem>}
      {!readOnly && <>
        <MenuItem icon={<Share2 />} onSelect={() => setShare({ kind: 'asset', id: a.id, name: a.name })}>{tr('Share')}</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Pencil />} onSelect={() => setRename({ kind: 'asset', id: a.id, name: a.name })}>{tr('Rename')}</MenuItem>
        <MenuItem icon={<Trash2 />} danger onSelect={async () => (await confirm({ title: tr('Delete this file?'), message: a.driveUrl ? tr('“{name}” will be deleted and moved to the Drive trash. This can’t be undone from the hub.', { name: a.name }) : tr('“{name}” will be deleted. This can’t be undone from the hub.', { name: a.name }), confirmLabel: tr('Delete'), danger: true })) && delAsset.mutate(a)}>{tr('Delete')}</MenuItem>
      </>}
    </Menu>
  );

  const columns = useMemo<ColumnDef<Asset, any>[]>(() => [
    { accessorKey: 'name', header: tr('Name'), cell: ({ row }) => {
      const I = kindIcon[row.original.kind];
      return <span className="flex max-w-[380px] items-center gap-2.5 font-medium"><I className="h-4 w-4 shrink-0 text-teal-600" /><span className="truncate">{row.original.name}</span>{isShared(row.original.id) && <SharedMark />}</span>;
    } },
    { accessorKey: 'kind', header: tr('Type'), cell: ({ getValue }) => <span className="capitalize text-muted">{String(getValue()).toLowerCase()}</span> },
    { accessorKey: 'size', header: tr('Size'), cell: ({ getValue }) => <span className="tabular-nums text-muted">{bytes(getValue())}</span> },
    { accessorKey: 'createdAt', header: tr('Uploaded'), cell: ({ getValue }) => <span className="text-muted">{dateLabel(getValue())}</span> },
    { id: 'where', header: tr('Stored'), cell: ({ row }) => <span className="text-muted">{row.original.driver === 'GDRIVE' ? tr('Google Drive') : tr('Hub storage')}</span> },
    { id: 'actions', header: '', cell: ({ row }) => assetMenu(row.original) },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [readOnly, shares.data]);

  const data = lib.data;
  return (
    <>
      <PageHeader tabTitle={tr('Files')}
        title={readOnly && data ? tr('{name}’s library', { name: data.owner.name }) : tr('My files')}
        subtitle={data ? tr('{files} · {size} — footage, photos and documents, organised in folders.', { files: plural(data.usage.files, '{n} file', '{n} files'), size: bytes(data.usage.bytes) }) : ' '}
        actions={!readOnly && <>
          {data?.folder && <Button variant="outline" onClick={() => setShare({ kind: 'folder', id: data.folder!.id, name: data.folder!.name })}><Share2 className="h-4 w-4" /> {tr('Share')}</Button>}
          <Button variant="outline" onClick={() => setNewFolder(true)}><FolderPlus className="h-4 w-4" /> {tr('New folder')}</Button>
          <Button onClick={() => setUploading(true)}><UploadCloud className="h-4 w-4" /> {tr('Upload')}</Button>
        </>}
      />
      {readOnly && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl bg-orange-50 px-4 py-3 text-sm text-orange-600">
          <ShieldCheck className="h-4 w-4" /> {tr('Admin view — you are browsing another member’s files (read-only).')}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <nav className="flex min-w-0 flex-1 items-center gap-1 text-base">
          <Link href={href()} className={cn('rounded-lg px-2 py-1 font-semibold hover:bg-surface', !folderId && 'text-teal-700')}>{tr('All files')}</Link>
          {data?.breadcrumbs.map((b, i) => (
            <span key={b.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
              <Link href={href(b.id)} className={cn('truncate rounded-lg px-2 py-1 font-semibold hover:bg-surface', i === data.breadcrumbs.length - 1 && 'text-teal-700')}>{b.name}</Link>
            </span>
          ))}
        </nav>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search all files')} className="h-10 pl-10" />
        </div>
        <div className="inline-flex rounded-full bg-surface p-1">
          {([['grid', LayoutGrid], ['list', List]] as const).map(([k, I]) => (
            <button key={k} onClick={() => setView(k)} className={cn('rounded-full p-2', view === k ? 'bg-card text-teal-700 shadow-sm' : 'text-muted')} aria-label={k}><I className="h-4 w-4" /></button>
          ))}
        </div>
      </div>

      {!folderId && !readOnly && !q && !!shares.data?.withMe.length && (
        <section className="mb-8">
          <h2 className="headline mb-3 flex items-center gap-2 text-base"><Users className="h-4 w-4 text-teal-500" />{tr('Shared with me')}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shares.data.withMe.map((s) => {
              const I = s.kind ? kindIcon[s.kind] : FolderIcon;
              return (
                <Card key={s.id} className="transition hover:shadow-float">
                  <a href={s.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-500"><I className="h-5 w-5" /></span>
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{s.name}</span><span className="block truncate text-xs text-muted">{tr('Shared by {name}', { name: s.by })}</span></span>
                  </a>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {lib.isLoading ? <GridSkeleton count={8} aspect="aspect-square" className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4" /> : !data ? <ErrorState what={tr('this folder')} error={lib.error} retry={() => lib.refetch()} /> : (
        <>
          {data.folders.length > 0 && (
            <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {data.folders.map((f) => (
                <Card key={f.id} className="group flex items-center gap-3 p-3 transition hover:shadow-float">
                  <button onClick={() => router.push(href(f.id))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-500"><FolderIcon className="h-5 w-5 fill-teal-500/20" /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{f.name}</span>
                      <span className="block text-xs text-muted">{isShared(f.id) && <SharedMark />}{plural(f._count.assets, '{n} file', '{n} files')}{f._count.children ? ` · ${plural(f._count.children, '{n} folder', '{n} folders')}` : ''}</span>
                    </span>
                  </button>
                  {!readOnly && (
                    <Menu trigger={<button className="rounded-full p-1.5 text-muted opacity-60 hover:bg-surface group-hover:opacity-100" aria-label={tr('Folder actions')}><MoreHorizontal className="h-4 w-4" /></button>}>
                      <MenuItem icon={<Share2 />} onSelect={() => setShare({ kind: 'folder', id: f.id, name: f.name })}>{tr('Share')}</MenuItem>
                      <MenuItem icon={<Pencil />} onSelect={() => setRename({ kind: 'folder', id: f.id, name: f.name })}>{tr('Rename')}</MenuItem>
                      <MenuItem icon={<Trash2 />} danger onSelect={async () => (await confirm({ title: tr('Delete “{name}”?', { name: f.name }), message: tr('The folder, its {children}{files} will be deleted. This can’t be undone.', { children: f._count.children ? tr('{n} sub-folder(s) and ', { n: f._count.children }) : '', files: tr('{n} file(s)', { n: f._count.assets }) }), confirmLabel: tr('Delete folder'), danger: true })) && delFolder.mutate(f)}>{tr('Delete folder')}</MenuItem>
                    </Menu>
                  )}
                </Card>
              ))}
            </div>
          )}

          {data.assets.length === 0 && data.folders.length === 0 ? (
            <Empty icon={<UploadCloud />} title={q ? tr('No files match') : tr('This folder is empty')} text={readOnly ? undefined : tr('Upload footage, photos or documents — or create folders to organise them.')}
              action={!readOnly && !q && <Button onClick={() => setUploading(true)}><UploadCloud className="h-4 w-4" /> {tr('Upload files')}</Button>} />
          ) : view === 'list' ? (
            <DataTable data={data.assets} columns={columns} onRowClick={setViewing} empty="No files in this folder" />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {data.assets.map((a) => (
                <div key={a.id} className="group">
                  <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-square" />
                  <div className="mt-2 flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-sm font-medium"><span className="truncate">{a.name}</span>{isShared(a.id) && <SharedMark />}</p>
                      <p className="text-xs text-muted">{bytes(a.size)} · {timeAgo(a.createdAt)}</p>
                    </div>
                    {assetMenu(a)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <AssetViewer asset={viewing} onClose={() => setViewing(null)} canShare={canShareFile(me, viewing)} />
      <ShareDialog item={share} onClose={() => setShare(null)} />
      <NewFolderDialog open={newFolder} onOpenChange={setNewFolder} parentId={folderId} onDone={refresh} />
      <UploadDialog open={uploading} onOpenChange={setUploading} folderId={folderId} folderName={data?.breadcrumbs.at(-1)?.name} onDone={refresh} />
      <RenameDialog item={rename} onClose={() => setRename(null)} onDone={refresh} />
    </>
  );
}

const SharedMark = () => <span title={tr('Shared')} className="mr-1 inline-block shrink-0 align-[-2px] text-teal-600"><Users className="h-3.5 w-3.5" /><span className="sr-only">{tr('Shared')}</span></span>;

function NewFolderDialog({ open, onOpenChange, parentId, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; parentId?: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => api('/library/folders', { method: 'POST', json: { name, parentId: parentId || undefined } }),
    onSuccess: () => { onDone(); onOpenChange(false); setName(''); toast.success(tr('Folder created')); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('New folder')} icon={<FolderPlus className="h-[18px] w-[18px]" />}>
      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
        <Field label={tr('Folder name')}><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('e.g. Rushes — 08 May shoot')} required /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button><Button type="submit" loading={create.isPending}>{tr('Create')}</Button></div>
      </form>
    </Dialog>
  );
}

function UploadDialog({ open, onOpenChange, folderId, folderName }: { open: boolean; onOpenChange: (v: boolean) => void; folderId?: string; folderName?: string; onDone?: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const { enqueue } = useUploads();
  function go() {
    enqueue(files, { folderId: folderId || undefined, label: folderName ?? tr('My files') });
    toast.success(plural(files.length, '{n} file uploading — follow progress in the corner', '{n} files uploading — follow progress in the corner'));
    setFiles([]);
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('Upload files')} description={tr('Into {place} · big videos resume if the connection drops', { place: folderName ?? tr('your library') })} icon={<UploadCloud className="h-[18px] w-[18px]" />}>
      <div className="space-y-4">
        <Dropzone files={files} onChange={setFiles} compact />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button>
          <Button onClick={go} disabled={!files.length}>Upload {files.length || ''}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function RenameDialog({ item, onClose, onDone }: { item: { kind: 'folder' | 'asset'; id: string; name: string } | null; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const save = useMutation({
    mutationFn: () => api(item!.kind === 'folder' ? `/library/folders/${item!.id}` : `/library/assets/${item!.id}`, { method: 'PATCH', json: { name } }),
    onSuccess: () => { onDone(); onClose(); },
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()} title={tr('Rename')} icon={<Pencil className="h-[18px] w-[18px]" />}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
        <Input autoFocus defaultValue={item?.name} key={item?.id} onChange={(e) => setName(e.target.value)} required />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>{tr('Cancel')}</Button><Button type="submit" loading={save.isPending} disabled={!name}>{tr('Save')}</Button></div>
      </form>
    </Dialog>
  );
}
