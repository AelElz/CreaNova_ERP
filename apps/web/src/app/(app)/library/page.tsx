'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ChevronRight, Download, ExternalLink, Eye, Folder as FolderIcon, FolderPlus, HardDrive, LayoutGrid, List, MoreHorizontal, Pencil, Search, ShieldCheck, Trash2, UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, assetUrl } from '@/lib/api';
import { useUploads } from '@/lib/uploads';
import { useConfirm } from '@/components/confirm';
import type { Asset, Folder, LibraryView } from '@/lib/types';
import { bytes, dateLabel, timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { Card, Empty, GridSkeleton, PageHeader, Spinner } from '@/components/ui/misc';
import { AssetThumb, AssetViewer, kindIcon } from '@/components/asset-tile';
import { DataTable } from '@/components/data-table';
import { Dropzone } from '@/components/dropzone';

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
  const confirm = useConfirm();
  useEffect(() => { if (params.get('upload')) setUploading(true); }, [params]);

  const qs = new URLSearchParams({ ...(folderId && { folderId }), ...(ownerId && { ownerId }), ...(q && { q }) }).toString();
  const lib = useQuery({ queryKey: ['library', qs], queryFn: () => api<LibraryView>(`/library?${qs}`) });
  const readOnly = !!ownerId && ownerId !== me.id;
  const href = (f?: string) => `/library?${new URLSearchParams({ ...(f && { folder: f }), ...(ownerId && { owner: ownerId }) })}`;
  const refresh = () => qc.invalidateQueries({ queryKey: ['library'] });

  const delFolder = useMutation({
    mutationFn: (f: Folder) => api<{ deletedFiles: number }>(`/library/folders/${f.id}`, { method: 'DELETE' }),
    onSuccess: (r) => { refresh(); toast.success(`Folder deleted (${r.deletedFiles} files)`); },
    onError: (e) => toast.error((e as Error).message),
  });
  const delAsset = useMutation({
    mutationFn: (a: Asset) => api(`/library/assets/${a.id}`, { method: 'DELETE' }),
    onSuccess: () => { refresh(); toast.success('File deleted'); },
    onError: (e) => toast.error((e as Error).message),
  });

  const assetMenu = (a: Asset) => (
    <Menu trigger={<button onClick={(e) => e.stopPropagation()} className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label="File actions"><MoreHorizontal className="h-4 w-4" /></button>}>
      <MenuItem icon={<Eye />} onSelect={() => setViewing(a)}>Open</MenuItem>
      <MenuItem icon={<Download />} onSelect={() => (window.location.href = assetUrl.download(a.id))}>Download</MenuItem>
      {a.driveUrl && <MenuItem icon={<ExternalLink />} onSelect={() => window.open(a.driveUrl!, '_blank')}>Open in Drive</MenuItem>}
      {!readOnly && <>
        <MenuSeparator />
        <MenuItem icon={<Pencil />} onSelect={() => setRename({ kind: 'asset', id: a.id, name: a.name })}>Rename</MenuItem>
        <MenuItem icon={<Trash2 />} danger onSelect={async () => (await confirm({ title: 'Delete this file?', message: <>“{a.name}” will be deleted{a.driveUrl ? ' and moved to the Drive trash' : ''}. This can’t be undone from the hub.</>, confirmLabel: 'Delete', danger: true })) && delAsset.mutate(a)}>Delete</MenuItem>
      </>}
    </Menu>
  );

  const columns = useMemo<ColumnDef<Asset, any>[]>(() => [
    { accessorKey: 'name', header: 'Name', cell: ({ row }) => {
      const I = kindIcon[row.original.kind];
      return <span className="flex max-w-[380px] items-center gap-2.5 font-medium"><I className="h-4 w-4 shrink-0 text-teal-600" /><span className="truncate">{row.original.name}</span></span>;
    } },
    { accessorKey: 'kind', header: 'Type', cell: ({ getValue }) => <span className="capitalize text-muted">{String(getValue()).toLowerCase()}</span> },
    { accessorKey: 'size', header: 'Size', cell: ({ getValue }) => <span className="tabular-nums text-muted">{bytes(getValue())}</span> },
    { accessorKey: 'createdAt', header: 'Uploaded', cell: ({ getValue }) => <span className="text-muted">{dateLabel(getValue())}</span> },
    { id: 'where', header: 'Stored', cell: ({ row }) => <span className="text-muted">{row.original.driver === 'GDRIVE' ? 'Google Drive' : 'Hub storage'}</span> },
    { id: 'actions', header: '', cell: ({ row }) => assetMenu(row.original) },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [readOnly]);

  const data = lib.data;
  return (
    <>
      <PageHeader
        icon={<HardDrive />}
        eyebrow="(03) footage & documents"
        tabTitle="Library"
        title={readOnly && data ? `${data.owner.name}’s library` : 'My library'}
        subtitle={data ? `${data.usage.files} files · ${bytes(data.usage.bytes)} — footage, photos and documents, organised in folders.` : ' '}
        actions={!readOnly && <>
          <Button variant="outline" onClick={() => setNewFolder(true)}><FolderPlus className="h-4 w-4" /> New folder</Button>
          <Button onClick={() => setUploading(true)}><UploadCloud className="h-4 w-4" /> Upload</Button>
        </>}
      />
      {readOnly && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl bg-orange-50 px-4 py-3 text-sm text-orange-600">
          <ShieldCheck className="h-4 w-4" /> Admin view — you are browsing another member’s files (read-only).
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <nav className="flex min-w-0 flex-1 items-center gap-1 text-[15px]">
          <Link href={href()} className={cn('rounded-lg px-2 py-1 font-semibold hover:bg-surface', !folderId && 'text-teal-700')}>Library</Link>
          {data?.breadcrumbs.map((b, i) => (
            <span key={b.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
              <Link href={href(b.id)} className={cn('truncate rounded-lg px-2 py-1 font-semibold hover:bg-surface', i === data.breadcrumbs.length - 1 && 'text-teal-700')}>{b.name}</Link>
            </span>
          ))}
        </nav>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all files" className="h-10 pl-10" />
        </div>
        <div className="inline-flex rounded-full bg-surface p-1">
          {([['grid', LayoutGrid], ['list', List]] as const).map(([k, I]) => (
            <button key={k} onClick={() => setView(k)} className={cn('rounded-full p-2', view === k ? 'bg-card text-teal-700 shadow-sm' : 'text-muted')} aria-label={k}><I className="h-4 w-4" /></button>
          ))}
        </div>
      </div>

      {lib.isLoading ? <GridSkeleton count={8} aspect="aspect-square" className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4" /> : !data ? null : (
        <>
          {data.folders.length > 0 && (
            <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {data.folders.map((f) => (
                <Card key={f.id} className="group flex items-center gap-3 p-3 transition hover:shadow-float">
                  <button onClick={() => router.push(href(f.id))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-500"><FolderIcon className="h-5 w-5 fill-teal-500/20" /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{f.name}</span>
                      <span className="block text-xs text-muted">{f._count.assets} files{f._count.children ? ` · ${f._count.children} folders` : ''}</span>
                    </span>
                  </button>
                  {!readOnly && (
                    <Menu trigger={<button className="rounded-full p-1.5 text-muted opacity-60 hover:bg-surface group-hover:opacity-100" aria-label="Folder actions"><MoreHorizontal className="h-4 w-4" /></button>}>
                      <MenuItem icon={<Pencil />} onSelect={() => setRename({ kind: 'folder', id: f.id, name: f.name })}>Rename</MenuItem>
                      <MenuItem icon={<Trash2 />} danger onSelect={async () => (await confirm({ title: `Delete “${f.name}”?`, message: <>The folder, its {f._count.children ? `${f._count.children} sub-folder(s) and ` : ''}{f._count.assets} file(s) will be deleted. This can’t be undone.</>, confirmLabel: 'Delete folder', danger: true })) && delFolder.mutate(f)}>Delete folder</MenuItem>
                    </Menu>
                  )}
                </Card>
              ))}
            </div>
          )}

          {data.assets.length === 0 && data.folders.length === 0 ? (
            <Empty icon={<UploadCloud />} title={q ? 'No files match' : 'This folder is empty'} text={readOnly ? undefined : 'Upload footage, photos or documents — or create folders to organise them.'}
              action={!readOnly && !q && <Button onClick={() => setUploading(true)}><UploadCloud className="h-4 w-4" /> Upload files</Button>} />
          ) : view === 'list' ? (
            <DataTable data={data.assets} columns={columns} onRowClick={setViewing} empty="No files in this folder" />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {data.assets.map((a) => (
                <div key={a.id} className="group">
                  <AssetThumb asset={a} onClick={() => setViewing(a)} className="aspect-square" />
                  <div className="mt-2 flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{a.name}</p>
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

      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
      <NewFolderDialog open={newFolder} onOpenChange={setNewFolder} parentId={folderId} onDone={refresh} />
      <UploadDialog open={uploading} onOpenChange={setUploading} folderId={folderId} folderName={data?.breadcrumbs.at(-1)?.name} onDone={refresh} />
      <RenameDialog item={rename} onClose={() => setRename(null)} onDone={refresh} />
    </>
  );
}

function NewFolderDialog({ open, onOpenChange, parentId, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; parentId?: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => api('/library/folders', { method: 'POST', json: { name, parentId: parentId || undefined } }),
    onSuccess: () => { onDone(); onOpenChange(false); setName(''); toast.success('Folder created'); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New folder" icon={<FolderPlus className="h-[18px] w-[18px]" />}>
      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
        <Field label="Folder name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rushes — 08 May shoot" required /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={create.isPending}>Create</Button></div>
      </form>
    </Dialog>
  );
}

function UploadDialog({ open, onOpenChange, folderId, folderName }: { open: boolean; onOpenChange: (v: boolean) => void; folderId?: string; folderName?: string; onDone?: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const { enqueue } = useUploads();
  function go() {
    enqueue(files, { folderId: folderId || undefined, label: folderName ?? 'My library' });
    toast.success(`${files.length} file${files.length > 1 ? 's' : ''} uploading — follow progress in the corner`);
    setFiles([]);
    onOpenChange(false);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Upload files" description={`Into ${folderName ?? 'your library'} · big videos resume if the connection drops`} icon={<UploadCloud className="h-[18px] w-[18px]" />}>
      <div className="space-y-4">
        <Dropzone files={files} onChange={setFiles} compact />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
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
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()} title="Rename" icon={<Pencil className="h-[18px] w-[18px]" />}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
        <Input autoFocus defaultValue={item?.name} key={item?.id} onChange={(e) => setName(e.target.value)} required />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} disabled={!name}>Save</Button></div>
      </form>
    </Dialog>
  );
}
