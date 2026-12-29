import { tr } from '@/lib/i18n';
import { CSRF_HEADER, csrfToken, isCsrfFailure, isUnsafe, setCsrfToken } from '@/lib/csrf';
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const BASE = '/api';

/**
 * Plain-language message for any error, so people always know what happened and what to do.
 * Server validation messages (400/413/422) are kept because they name the exact field or limit.
 */
export function friendlyError(e: unknown): string {
  const status = e instanceof ApiError ? e.status : undefined;
  const raw = e instanceof Error ? e.message : '';
  if (status === 0 || (typeof navigator !== 'undefined' && !navigator.onLine) || /failed to fetch|network/i.test(raw))
    return tr('Can’t reach the hub — check your connection. Nothing was saved.');
  if (status === 401) return tr('Your session ended — sign in again to continue.');
  if (status === 403) return tr('You don’t have access to this. Ask a studio admin if you need it.');
  if (status === 404) return tr('This no longer exists — it may have been deleted, or the link is wrong.');
  if (status === 409) return raw && raw !== 'Conflict' ? raw : tr('Someone else changed this a moment ago — refresh to see the latest.');
  if (status && status >= 500) return tr('Something went wrong on the server. Try again — if it keeps happening, tell your studio admin.');
  return raw || tr('Something went wrong. Try again.');
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}, retried = false): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    const csrf: Record<string, string> = isUnsafe(rest.method) ? { [CSRF_HEADER]: await csrfToken() } : {};
    res = await fetch(`${BASE}${path}`, {
      credentials: 'include',
      ...rest,
      headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...csrf, ...(headers as Record<string, string> | undefined) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'Network error');
  }
  if (!res.ok) {
    let message = res.statusText;
    let body: unknown = null;
    try {
      body = await res.json();
      const m = (body as { message?: string | string[] }).message;
      message = Array.isArray(m) ? m.join(', ') : m ?? message;
    } catch {}
    // Expired or missing CSRF token (e.g. the API restarted): get a fresh one and try once more.
    if (isCsrfFailure(res.status, body) && !retried) return api<T>(path, init, true);
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/')) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ApiError(res.status, message);
  }
  if (path === '/auth/logout') setCsrfToken(null);
  if (res.status === 204) return undefined as T;
  const data = (await res.json()) as T;
  // Sign-in rotates the CSRF secret and hands back the new token.
  const fresh = (data as { csrfToken?: unknown } | null)?.csrfToken;
  if (typeof fresh === 'string') setCsrfToken(fresh);
  return data;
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
export async function upload<T>(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<T> {
  const base = directBase();
  const csrf = await csrfToken();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader(CSRF_HEADER, csrf);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else {
        isCsrfFailure(xhr.status, body);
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

/** The same files, opened with a share link instead of an account. */
export const sharedAssetUrl = (token: string) => {
  const base = `${BASE}/shared/${encodeURIComponent(token)}/files`;
  return { content: (id: string) => `${base}/${id}/content`, download: (id: string) => `${base}/${id}/download`, thumb: (id: string) => `${base}/${id}/thumbnail` };
};
