export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const BASE = '/api';

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    ...rest,
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = Array.isArray(body.message) ? body.message.join(', ') : body.message ?? message;
    } catch {}
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/')) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/**
 * Base URL for traffic that should skip the Next.js proxy (big uploads, live events).
 * "auto" (default): same host the page was opened on, API port 4000 — works for localhost,
 * 127.0.0.1 and the office network IP alike. Set "/api" in production behind nginx.
 */
export function directBase() {
  const env = process.env.NEXT_PUBLIC_UPLOAD_URL || 'auto';
  return env === 'auto' ? `${window.location.protocol}//${window.location.hostname}:4000` : env;
}

/** Multipart upload with progress (XHR) — used for small files such as avatars. */
export function upload<T>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  const base = directBase();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}${path}`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else {
        const m = (body as { message?: string | string[] } | null)?.message;
        reject(new ApiError(xhr.status, Array.isArray(m) ? m.join(', ') : m ?? 'Upload failed'));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, 'Network error during upload'));
    xhr.send(form);
  });
}

export const assetUrl = {
  content: (id: string) => `${BASE}/assets/${id}/content`,
  download: (id: string) => `${BASE}/assets/${id}/download`,
  thumb: (id: string) => `${BASE}/assets/${id}/thumbnail`,
  avatar: (userId: string, key?: string | null) => (key ? `${BASE}/assets/avatar/${userId}?v=${encodeURIComponent(key)}` : null),
};
