/**
 * CSRF token, kept only in memory (never in localStorage or a readable cookie).
 * The API makes it at GET /auth/csrf and pairs it with an HttpOnly cookie; every
 * POST / PUT / PATCH / DELETE sends it back in the X-CSRF-Token header.
 */
export const CSRF_HEADER = 'X-CSRF-Token';
let token: string | null = null;
let pending: Promise<string> | null = null;

export const setCsrfToken = (t: string | null) => {
  token = t;
};

export async function csrfToken(): Promise<string> {
  if (token) return token;
  pending ??= fetch('/api/auth/csrf', { credentials: 'include', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`csrf ${r.status}`))))
    .then((j: { csrfToken: string }) => (token = j.csrfToken))
    .finally(() => {
      pending = null;
    });
  return pending;
}

export const isUnsafe = (method?: string) => !['GET', 'HEAD', 'OPTIONS'].includes((method ?? 'GET').toUpperCase());

/** True for the API's "security check failed" answer: the token is dropped so the next call gets a fresh one. */
export function isCsrfFailure(status: number, body: unknown) {
  const bad = status === 403 && (body as { code?: string } | null)?.code === 'CSRF';
  if (bad) token = null;
  return bad;
}
