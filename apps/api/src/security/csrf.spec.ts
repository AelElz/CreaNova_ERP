import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { csrfConfig, csrfMiddleware, csrfTokenFor, csrfTokenMatches, issueCsrfToken, type CsrfConfig } from './csrf';

const cfg: CsrfConfig = { key: 'k'.repeat(48), cookieName: 'cnh_csrf', secure: false, sessionCookie: 'cnh_session' };

function app(c = cfg) {
  const a = express();
  a.use(cookieParser());
  a.use(csrfMiddleware(c));
  a.get('/auth/csrf', (req, res) => res.json({ csrfToken: issueCsrfToken(req, res, c) }));
  a.post('/auth/login', (req, res) => res.json({ csrfToken: issueCsrfToken(req, res, c, true) }));
  a.all('/thing', (_req, res) => res.json({ ok: true }));
  return a;
}

/** Fetches a token the way the browser does: cookie + JSON body. */
async function session(a = app()) {
  const res = await request(a).get('/auth/csrf');
  const cookie = res.headers['set-cookie'] as unknown as string[];
  return { cookie, token: res.body.csrfToken as string, setCookie: cookie[0] };
}

describe('CSRF token helpers', () => {
  it('accepts the token made from the same secret and key', () => {
    expect(csrfTokenMatches('secret', csrfTokenFor('secret', cfg.key), cfg.key)).toBe(true);
  });
  it('rejects a token from another secret, another key, or nothing', () => {
    const t = csrfTokenFor('secret', cfg.key);
    expect(csrfTokenMatches('other', t, cfg.key)).toBe(false);
    expect(csrfTokenMatches('secret', t, 'x'.repeat(48))).toBe(false);
    expect(csrfTokenMatches(undefined, t, cfg.key)).toBe(false);
    expect(csrfTokenMatches('secret', undefined, cfg.key)).toBe(false);
    expect(csrfTokenMatches('secret', 'a'.repeat(500), cfg.key)).toBe(false);
  });
  it('requires CSRF_SECRET in production and uses a __Host- cookie there', () => {
    expect(() => csrfConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toThrow(/CSRF_SECRET/);
    const prod = csrfConfig({ NODE_ENV: 'production', CSRF_SECRET: 's'.repeat(40) } as NodeJS.ProcessEnv);
    expect(prod.cookieName).toBe('__Host-cnh_csrf');
    expect(prod.secure).toBe(true);
  });
});

describe('CSRF middleware', () => {
  it('issues the secret in an HttpOnly, SameSite=Strict cookie and never returns the secret itself', async () => {
    const { setCookie, token } = await session();
    expect(setCookie).toMatch(/^cnh_csrf=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Strict/i);
    const secret = decodeURIComponent(setCookie.split(';')[0].split('=')[1]);
    expect(token).not.toBe(secret);
    expect(token).toBe(csrfTokenFor(secret, cfg.key));
  });

  it('lets safe methods through without a token', async () => {
    await request(app()).get('/thing').expect(200);
    await request(app()).head('/thing').expect(200);
  });

  it.each(['post', 'put', 'patch', 'delete'] as const)('blocks %s without a token', async (m) => {
    const { cookie } = await session();
    const res = await request(app())[m]('/thing').set('Cookie', cookie);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF');
  });

  it('blocks a forged request that has the cookie but a guessed token', async () => {
    const { cookie } = await session();
    await request(app()).post('/thing').set('Cookie', cookie).set('X-CSRF-Token', 'guess').expect(403);
  });

  it('blocks a token that belongs to a different browser', async () => {
    const a = app();
    const victim = await session(a);
    const attacker = await session(a);
    await request(a).post('/thing').set('Cookie', victim.cookie).set('X-CSRF-Token', attacker.token).expect(403);
  });

  it('allows the request with the matching cookie + header', async () => {
    const a = app();
    const { cookie, token } = await session(a);
    await request(a).post('/thing').set('Cookie', cookie).set('X-CSRF-Token', token).expect(200, { ok: true });
  });

  it('keeps the same token while the cookie lives, and rotates it at sign-in', async () => {
    const a = app();
    const first = await session(a);
    const again = await request(a).get('/auth/csrf').set('Cookie', first.cookie);
    expect(again.body.csrfToken).toBe(first.token);
    const login = await request(a).post('/auth/login').set('Cookie', first.cookie).set('X-CSRF-Token', first.token).expect(200);
    expect(login.body.csrfToken).not.toBe(first.token);
    expect((login.headers['set-cookie'] as unknown as string[])[0]).toMatch(/^cnh_csrf=/);
  });

  it('skips pure Bearer-token API clients (no browser cookies, nothing to forge)', async () => {
    await request(app()).post('/thing').set('Authorization', 'Bearer abc').expect(200);
  });

  it('does not skip Bearer when browser cookies are present', async () => {
    const { cookie } = await session();
    await request(app()).post('/thing').set('Cookie', cookie).set('Authorization', 'Bearer abc').expect(403);
  });
});
