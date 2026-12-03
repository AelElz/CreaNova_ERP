'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, directBase, friendlyError } from './api';
import { tr } from '@/lib/i18n';
import { CSRF_HEADER, csrfToken, isCsrfFailure } from './csrf';

export type UploadTarget = { origin?: 'portfolio'; folderId?: string; submissionId?: string; label: string };
export type UploadItem = {
  id: string;
  file: File;
  target: UploadTarget;
  progress: number; // 0..100
  status: 'queued' | 'uploading' | 'retrying' | 'done' | 'error' | 'cancelled';
  error?: string;
  sessionId?: string;
};

type Ctx = {
  items: UploadItem[];
  enqueue: (files: File[], target: UploadTarget) => void;
  cancel: (id: string) => void;
  retry: (id: string) => void;
  clearFinished: () => void;
};
const UploadCtx = createContext<Ctx | null>(null);
export const useUploads = () => {
  const c = useContext(UploadCtx);
  if (!c) throw new Error('useUploads outside UploadProvider');
  return c;
};

const PARALLEL = 2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** PUT one chunk; resolves with the server's byte count. */
export async function putChunk(sessionId: string, offset: number, blob: Blob, signal: AbortSignal, onProgress: (loaded: number) => void) {
  const csrf = await csrfToken();
  return new Promise<{ received: number; done: boolean }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `${directBase()}/uploads/${sessionId}?offset=${offset}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader(CSRF_HEADER, csrf);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      let body: any = null;
      try { body = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else if (xhr.status === 409 && body?.received != null) resolve({ received: body.received, done: false });
      else if (isCsrfFailure(xhr.status, body)) reject(new ApiError(0, 'Security token refreshed — retrying'));
      else reject(new ApiError(xhr.status, body?.message ?? 'Upload failed'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Network error'));
    signal.addEventListener('abort', () => { xhr.abort(); reject(new ApiError(-1, 'cancelled')); });
    xhr.send(blob);
  });
}

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${directBase()}${path}`, {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', [CSRF_HEADER]: await csrfToken() }, body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, Array.isArray(json.message) ? json.message.join(', ') : json.message ?? 'Upload failed');
  return json as T;
}

/**
 * Background, resumable uploads. Files go up in 8 MB chunks; a dropped connection retries and
 * resumes from the last byte the server has. People can keep using the hub while it runs.
 */
export function UploadProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [items, setItems] = useState<UploadItem[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const running = useRef(new Set<string>());
  const aborts = useRef(new Map<string, AbortController>());

  const patch = useCallback((id: string, p: Partial<UploadItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i))), []);

  const run = useCallback(async (item: UploadItem) => {
    running.current.add(item.id);
    const ctrl = new AbortController();
    aborts.current.set(item.id, ctrl);
    try {
      patch(item.id, { status: 'uploading', error: undefined });
      let sessionId = item.sessionId;
      let offset = 0;
      let chunkSize = 8 * 1024 * 1024;
      if (sessionId) {
        const st = await api<{ received: number }>(`/uploads/${sessionId}`).catch(() => null);
        if (st) offset = st.received; else sessionId = undefined;
      }
      if (!sessionId) {
        const init = await postJson<{ id: string; chunkSize: number }>('/uploads', {
          name: item.file.name, size: item.file.size, mimeType: item.file.type || 'application/octet-stream',
          origin: item.target.origin, folderId: item.target.folderId, submissionId: item.target.submissionId,
        });
        sessionId = init.id;
        chunkSize = init.chunkSize;
        patch(item.id, { sessionId });
      }
      let failures = 0;
      while (offset < item.file.size) {
        const blob = item.file.slice(offset, Math.min(offset + chunkSize, item.file.size));
        try {
          const r = await putChunk(sessionId!, offset, blob, ctrl.signal, (loaded) =>
            patch(item.id, { progress: Math.min(99, Math.round(((offset + loaded) / item.file.size) * 100)) }),
          );
          offset = r.received;
          failures = 0;
          if (itemsRef.current.find((i) => i.id === item.id)?.status === 'retrying') patch(item.id, { status: 'uploading' });
          if (r.done) break;
        } catch (e) {
          const err = e as ApiError;
          if (err.status === -1) throw err; // cancelled
          if (err.status >= 400 && err.status < 500) throw err; // real error, not the network
          failures++;
          if (failures > 8) throw err;
          patch(item.id, { status: 'retrying', error: tr('Connection lost — retrying…') });
          await sleep(Math.min(30_000, 1000 * 2 ** failures));
          const st = await api<{ received: number }>(`/uploads/${sessionId}`).catch(() => null);
          if (st) offset = st.received;
        }
      }
      patch(item.id, { status: 'done', progress: 100, error: undefined });
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['library'] });
      qc.invalidateQueries({ queryKey: ['delivery'] });
    } catch (e) {
      const err = e as ApiError;
      if (err.status === -1) patch(item.id, { status: 'cancelled' });
      else {
        patch(item.id, { status: 'error', error: friendlyError(err) });
        toast.error(tr('“{name}” failed: {reason}', { name: item.file.name, reason: friendlyError(err) }));
      }
    } finally {
      running.current.delete(item.id);
      aborts.current.delete(item.id);
    }
  }, [patch, qc]);

  // Scheduler: keep up to PARALLEL uploads running
  useEffect(() => {
    const active = items.filter((i) => running.current.has(i.id)).length;
    const next = items.filter((i) => i.status === 'queued' && !running.current.has(i.id)).slice(0, Math.max(0, PARALLEL - active));
    next.forEach((i) => run(i));
  }, [items, run]);

  // Warn before closing the tab mid-upload
  useEffect(() => {
    const busy = items.some((i) => ['queued', 'uploading', 'retrying'].includes(i.status));
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [items]);

  const enqueue = useCallback((files: File[], target: UploadTarget) => {
    setItems((list) => [
      ...list,
      ...files.map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, target, progress: 0, status: 'queued' as const })),
    ]);
  }, []);

  const cancel = useCallback((id: string) => {
    const item = itemsRef.current.find((i) => i.id === id);
    aborts.current.get(id)?.abort();
    if (item?.sessionId) csrfToken().then((t) => fetch(`${directBase()}/uploads/${item.sessionId}`, { method: 'DELETE', credentials: 'include', headers: { [CSRF_HEADER]: t } })).catch(() => undefined);
    patch(id, { status: 'cancelled' });
  }, [patch]);

  const retry = useCallback((id: string) => patch(id, { status: 'queued', error: undefined }), [patch]);
  const clearFinished = useCallback(() => setItems((l) => l.filter((i) => !['done', 'cancelled', 'error'].includes(i.status))), []);

  return <UploadCtx.Provider value={{ items, enqueue, cancel, retry, clearFinished }}>{children}</UploadCtx.Provider>;
}
