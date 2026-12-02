import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * CSRF protection — "signed double-submit" pattern (OWASP recommended for stateless APIs).
 *
 * 1. GET /auth/csrf: the API makes a random secret, stores it in an HttpOnly, SameSite=Strict
 *    cookie (JavaScript can never read it), and returns csrfToken = HMAC(server key, secret).
 * 2. The web app keeps that token in memory and sends it in the X-CSRF-Token header on every
 *    POST / PUT / PATCH / DELETE.
 * 3. This middleware recomputes the HMAC from the cookie and compares it in constant time.
 *
 * A forged request from another site carries the cookie but cannot know the token, and cannot
 * compute it without the server key — so it is refused with 403.
 */
export const CSRF_HEADER = 'x-csrf-token';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export type CsrfConfig = { key: string; cookieName: string; secure: boolean; sessionCookie: string };

export function csrfConfig(env: NodeJS.ProcessEnv = process.env): CsrfConfig {
  const prod = env.NODE_ENV === 'production';
  const key = env.CSRF_SECRET || (prod ? '' : `dev-csrf:${env.JWT_SECRET ?? 'local'}`);
  if (!key || key.length < 32) {
    if (prod) throw new Error('CSRF_SECRET must be set (at least 32 characters) in production');
  }
  return {
    key,
    // "__Host-" cookies must be Secure, have Path=/ and no Domain: no subdomain can overwrite them.
    cookieName: env.CSRF_COOKIE_NAME ?? (prod ? '__Host-cnh_csrf' : 'cnh_csrf'),
    secure: prod,
    sessionCookie: env.COOKIE_NAME ?? 'cnh_session',
  };
}

export const newCsrfSecret = () => randomBytes(32).toString('base64url');

export const csrfTokenFor = (secret: string, key: string) => createHmac('sha256', key).update(`csrf:${secret}`).digest('base64url');

export function csrfTokenMatches(secret: string | undefined, token: string | undefined, key: string): boolean {
  if (!secret || !token || token.length > 128) return false;
  const expected = Buffer.from(csrfTokenFor(secret, key));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export const csrfCookieOptions = (cfg: CsrfConfig) => ({
  httpOnly: true,
  secure: cfg.secure,
  sameSite: 'strict' as const,
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
});

/** Returns the token for this browser, creating (and setting) the secret cookie when needed. */
export function issueCsrfToken(req: Request, res: Response, cfg: CsrfConfig, rotate = false): string {
  let secret: string | undefined = rotate ? undefined : req.cookies?.[cfg.cookieName];
  if (!secret || secret.length < 32) {
    secret = newCsrfSecret();
    res.cookie(cfg.cookieName, secret, csrfCookieOptions(cfg));
  }
  return csrfTokenFor(secret, cfg.key);
}

export function csrfMiddleware(cfg: CsrfConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE.has(req.method)) return next();
    // Pure API clients (Authorization: Bearer, no browser cookies) can't be forged cross-site.
    const usesCookies = !!req.cookies?.[cfg.sessionCookie] || !!req.cookies?.[cfg.cookieName];
    if (!usesCookies && req.headers.authorization?.startsWith('Bearer ')) return next();
    const header = req.headers[CSRF_HEADER];
    const token = Array.isArray(header) ? header[0] : header;
    if (csrfTokenMatches(req.cookies?.[cfg.cookieName], token, cfg.key)) return next();
    res.status(403).json({ statusCode: 403, code: 'CSRF', message: 'Security check failed — refresh the page and try again.' });
  };
}
