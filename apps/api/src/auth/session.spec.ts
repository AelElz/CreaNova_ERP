import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { renewSession, sessionCookieName, setSessionCookie } from './session';

const DAY = 24 * 3600;
const jwt = new JwtService({ secret: 's'.repeat(48), signOptions: { expiresIn: '90d' } });
const user = { id: 'u1', role: 'MEMBER' as const };
const now = () => Math.floor(Date.now() / 1000);
const response = () => {
  const cookie = jest.fn();
  return { cookie, res: { cookie } as unknown as Response };
};
const request = (token?: string, headers = {}) =>
  ({ headers, cookies: token ? { [sessionCookieName()]: token } : {} }) as unknown as Request;

describe('session', () => {
  it('keeps the cookie as long as the token', () => {
    const { cookie, res } = response();
    setSessionCookie(res, jwt, jwt.sign({ sub: 'u1' }));
    const opts = cookie.mock.calls[0][2];
    expect(opts.httpOnly).toBe(true);
    expect(opts.maxAge / 1000).toBeGreaterThan(90 * DAY - 10);
    expect(opts.maxAge / 1000).toBeLessThanOrEqual(90 * DAY);
  });

  it('renews a session older than a day', async () => {
    const { cookie, res } = response();
    await renewSession(request(jwt.sign({ sub: 'u1', iat: now() - 2 * DAY })), res, jwt, user);
    const renewed = jwt.verify(cookie.mock.calls[0][1]);
    expect(renewed.sub).toBe('u1');
    expect(renewed.exp).toBeGreaterThan(now() + 90 * DAY - 10);
  });

  it('leaves a recent session alone', async () => {
    const { cookie, res } = response();
    await renewSession(request(jwt.sign({ sub: 'u1' })), res, jwt, user);
    expect(cookie).not.toHaveBeenCalled();
  });

  it('sets no cookie without one, or for Bearer clients', async () => {
    const { cookie, res } = response();
    const old = jwt.sign({ sub: 'u1', iat: now() - 2 * DAY });
    await renewSession(request(), res, jwt, user);
    await renewSession(request(old, { authorization: 'Bearer x' }), res, jwt, user);
    expect(cookie).not.toHaveBeenCalled();
  });
});
