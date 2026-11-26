'use client';
import { api } from './api';
import { postJson, putChunk } from './uploads';
import type { Asset } from './types';

/**
 * Upload one file in resumable 8 MB chunks and resolve with the created asset.
 * Used for chat attachments and voice notes (origin "chat" keeps them out of the personal library).
 */
export async function uploadFileChunked(file: File, opts: { origin?: 'chat' } = {}, onProgress?: (pct: number) => void, signal?: AbortSignal): Promise<Asset> {
  const init = await postJson<{ id: string; chunkSize: number }>('/uploads', {
    name: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', origin: opts.origin,
  });
  const ctrl = new AbortController();
  signal?.addEventListener('abort', () => ctrl.abort());
  let offset = 0;
  let failures = 0;
  while (true) {
    const blob = file.slice(offset, Math.min(offset + init.chunkSize, file.size));
    try {
      const r = await putChunk(init.id, offset, blob, ctrl.signal, (loaded) => onProgress?.(Math.min(99, Math.round(((offset + loaded) / file.size) * 100))));
      offset = r.received;
      failures = 0;
      if ((r as { done: boolean; asset?: Asset }).done) {
        onProgress?.(100);
        return (r as unknown as { asset: Asset }).asset;
      }
    } catch (e) {
      const status = (e as { status?: number }).status ?? 0;
      if (status === -1 || (status >= 400 && status < 500) || ++failures > 6) throw e;
      await new Promise((res) => setTimeout(res, 1000 * 2 ** failures));
      const st = await api<{ received: number }>(`/uploads/${init.id}`).catch(() => null);
      if (st) offset = st.received;
    }
  }
}
