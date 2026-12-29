import type { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import type { AuthUser } from '../common/decorators';

/**
 * People stay signed in until they log out: a session lasts SESSION_LIFETIME, and opening the hub
 * renews it (at most once a day). Only a browser unused for that whole time has to sign in again.
 */
export const SESSION_LIFETIME = process.env.JWT_EXPIRES_IN || '90d';
const RENEW_AFTER_MS = 24 * 3600 * 1000;

type Claims = { iat?: number; exp?: number } | null;

export const sessionCookieName = () => process.env.COOKIE_NAME ?? 'cnh_session';

/** Session cookie: HttpOnly (JavaScript — and so any XSS — can't read it), Secure over HTTPS, SameSite. */
export const sessionCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

/** Stores the token in a cookie that expires together with it. */
export function setSessionCookie(res: Response, jwt: JwtService, token: string) {
  const claims = jwt.decode(token) as Claims;
  const maxAge = Math.max(0, (claims?.exp ?? 0) * 1000 - Date.now());
  res.cookie(sessionCookieName(), token, { ...sessionCookieOptions(), maxAge });
}

/** Call only after the guard has accepted the request: it trusts that the cookie was verified. */
export async function renewSession(req: Request, res: Response, jwt: JwtService, user: Pick<AuthUser, 'id' | 'role'>) {
  if (req.headers.authorization) return; // signed in with a Bearer token, not with the cookie
  const current = req.cookies?.[sessionCookieName()];
  if (!current) return;
  const claims = jwt.decode(current) as Claims;
  if (!claims?.iat || Date.now() - claims.iat * 1000 < RENEW_AFTER_MS) return;
  setSessionCookie(res, jwt, await jwt.signAsync({ sub: user.id, role: user.role }));
}
