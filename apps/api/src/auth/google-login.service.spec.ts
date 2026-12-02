import { GoogleLoginService } from './google-login.service';
import type { RedisService } from '../redis/redis.service';
import type { PrismaService } from '../prisma/prisma.service';

const token = jest.fn();
const verify = jest.fn();
jest.mock('googleapis', () => ({ google: { auth: { OAuth2: jest.fn().mockImplementation(() => ({
  generateAuthUrl: (options: Record<string, string>) => 'https://accounts.google.com/?' + new URLSearchParams(options),
  getToken: token, verifyIdToken: verify,
})) } } }));

describe('Google sign-in', () => {
  const original = process.env;
  const flows = new Map<string, string>();
  const users = jest.fn(), requests = jest.fn();
  const redis = { client: {
    set: async (key: string, value: string) => flows.set(key, value),
    getdel: async (key: string) => { const value = flows.get(key); flows.delete(key); return value; },
  } };
  const service = new GoogleLoginService(redis as unknown as RedisService,
    { user: { findUnique: users }, accessRequest: { upsert: requests } } as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    flows.clear();
    process.env = { ...original, GOOGLE_AUTH_ENABLED: 'true', GOOGLE_CLIENT_ID: 'client',
      GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_CALLBACK_URL: 'http://localhost/callback', GOOGLE_ALLOWED_DOMAINS: '' };
    token.mockResolvedValue({ tokens: { id_token: 'signed' } });
    users.mockResolvedValue(null);
    requests.mockResolvedValue({ rejected: false });
  });
  afterEach(() => { process.env = original; });

  async function start(extra = {}) {
    const { url, binding } = await service.start();
    const params = new URL(url).searchParams;
    const claims = { sub: 'subject', email: 'person@example.test', email_verified: true, nonce: params.get('nonce'), ...extra };
    verify.mockResolvedValue({ getPayload: () => claims });
    return { binding, state: params.get('state')!, finish: () => service.finish(binding, params.get('state'), 'code') };
  }

  it('binds the callback to its browser, consumes state once and queues the verified identity', async () => {
    const flow = await start();
    await expect(service.finish('a'.repeat(43), flow.state, 'code')).rejects.toThrow();
    expect(token).not.toHaveBeenCalled();
    await expect(flow.finish()).resolves.toBeNull();
    expect(verify).toHaveBeenCalledWith({ audience: 'client', idToken: 'signed' });
    expect(requests).toHaveBeenCalledTimes(1);
    await expect(flow.finish()).rejects.toThrow();
    expect(token).toHaveBeenCalledTimes(1);
  });
  it.each([{ nonce: 'unrelated' }, { email_verified: false }])('rejects invalid identity claims', async claims => {
    await expect((await start(claims)).finish()).rejects.toThrow();
    expect(users).not.toHaveBeenCalled();
  });
  it('enforces the configured Google Workspace domain', async () => {
    process.env.GOOGLE_ALLOWED_DOMAINS = 'example.test';
    await expect((await start()).finish()).rejects.toThrow();
    expect(users).not.toHaveBeenCalled();
  });
  it('refuses automatic linking to an existing email and refuses disabled accounts', async () => {
    users.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'existing' });
    await expect((await start()).finish()).rejects.toThrow();
    users.mockResolvedValueOnce({ isActive: false });
    await expect((await start()).finish()).rejects.toThrow();
    expect(requests).not.toHaveBeenCalled();
  });
  it('admits an approved subject and blocks a rejected request', async () => {
    const member = { id: 'member', isActive: true };
    users.mockResolvedValueOnce(member);
    await expect((await start()).finish()).resolves.toEqual(member);
    requests.mockResolvedValueOnce({ rejected: true });
    await expect((await start()).finish()).rejects.toThrow();
  });
});
