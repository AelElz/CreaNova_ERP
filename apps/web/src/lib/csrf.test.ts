import { afterEach, describe, expect, it, vi } from 'vitest';

describe('CSRF client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('fetches the token once, keeps it in memory, and shares one request between callers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ csrfToken: 'tok-1' }) });
    vi.stubGlobal('fetch', fetchMock);
    const { csrfToken } = await import('./csrf');
    const [a, b] = await Promise.all([csrfToken(), csrfToken()]);
    expect(a).toBe('tok-1');
    expect(b).toBe('tok-1');
    expect(await csrfToken()).toBe('tok-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/csrf', expect.objectContaining({ credentials: 'include', cache: 'no-store' }));
  });

  it('drops the token after a CSRF failure so the next call gets a fresh one', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ csrfToken: 'old' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ csrfToken: 'new' }) });
    vi.stubGlobal('fetch', fetchMock);
    const { csrfToken, isCsrfFailure } = await import('./csrf');
    expect(await csrfToken()).toBe('old');
    expect(isCsrfFailure(403, { code: 'CSRF' })).toBe(true);
    expect(await csrfToken()).toBe('new');
    expect(isCsrfFailure(403, { code: 'FORBIDDEN' })).toBe(false);
    expect(isCsrfFailure(500, { code: 'CSRF' })).toBe(false);
  });

  it('only marks state-changing methods as needing the token', async () => {
    const { isUnsafe } = await import('./csrf');
    expect(['GET', 'HEAD', 'OPTIONS', undefined].map(isUnsafe)).toEqual([false, false, false, false]);
    expect(['POST', 'put', 'PATCH', 'DELETE'].map(isUnsafe)).toEqual([true, true, true, true]);
  });
});
