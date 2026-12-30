import { GoogleLoginService, nameFromEmail, usernameFromEmail } from './google-login.service';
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
  const users = jest.fn(), requests = jest.fn(), formRequest = jest.fn(), file = jest.fn();
  const clearRequest = jest.fn(), link = jest.fn();
  const redis = { client: {
    set: async (key: string, value: string) => flows.set(key, value),
    getdel: async (key: string) => { const value = flows.get(key); flows.delete(key); return value; },
  } };
  const notifyAdmins = jest.fn();
  const service = new GoogleLoginService(redis as unknown as RedisService,
    { user: { findUnique: users, updateMany: link }, activity: { create: jest.fn() },
      accessRequest: { findUnique: requests, findFirst: formRequest, upsert: file, deleteMany: clearRequest } } as unknown as PrismaService, { notifyAdmins } as never);

  beforeEach(() => {
    jest.clearAllMocks();
    flows.clear();
    process.env = { ...original, GOOGLE_AUTH_ENABLED: 'true', GOOGLE_CLIENT_ID: 'client',
      GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_CALLBACK_URL: 'http://localhost/callback', GOOGLE_ALLOWED_DOMAINS: '' };
    token.mockResolvedValue({ tokens: { id_token: 'signed' } });
    users.mockResolvedValue(null);
    requests.mockResolvedValue(null);
    link.mockResolvedValue({ count: 1 });
    formRequest.mockResolvedValue(null);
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
    expect(file).toHaveBeenCalledTimes(1);
    expect(file.mock.calls[0][0].create).toEqual({ subject: 'subject', email: 'person@example.test', name: 'person' });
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
  it.each([{ email: 'person@gmail.com' }, { hd: 'example.test' }])('links an existing password account when Google vouches for the e-mail', async claims => {
    const member = { id: 'existing', isActive: true };
    users.mockResolvedValueOnce(null).mockResolvedValueOnce(member);
    await expect((await start(claims)).finish()).resolves.toEqual(member);
    expect(link).toHaveBeenCalledWith({ where: { id: 'existing', googleId: null }, data: { googleId: 'subject' } });
    expect(file).not.toHaveBeenCalled();
  });
  it('does not link an address Google cannot vouch for, a disabled account, or over another Google account', async () => {
    users.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'existing', isActive: true });
    await expect((await start()).finish()).rejects.toThrow('existing account');
    users.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'existing', isActive: false });
    await expect((await start({ hd: 'example.test' })).finish()).rejects.toThrow();
    expect(link).not.toHaveBeenCalled();
    link.mockResolvedValueOnce({ count: 0 });
    users.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'existing', isActive: true });
    await expect((await start({ hd: 'example.test' })).finish()).rejects.toThrow('already linked');
    expect(file).not.toHaveBeenCalled();
  });
  it('refuses disabled accounts', async () => {
    users.mockResolvedValueOnce({ isActive: false });
    await expect((await start()).finish()).rejects.toThrow();
    expect(file).not.toHaveBeenCalled();
  });
  it('admits a known subject and blocks a person an admin refused', async () => {
    const member = { id: 'member', isActive: true };
    users.mockResolvedValueOnce(member);
    await expect((await start()).finish()).resolves.toEqual(member);
    requests.mockResolvedValueOnce({ rejected: true });
    await expect((await start()).finish()).rejects.toThrow();
    expect(file).not.toHaveBeenCalled();
  });
  it('does not queue someone twice who already filled in the sign-up form', async () => {
    formRequest.mockResolvedValueOnce({ subject: 'signup-1' });
    await expect((await start()).finish()).resolves.toBeNull();
    expect(file).not.toHaveBeenCalled();
  });
  it('takes the starting name and username from the e-mail', () => {
    expect(nameFromEmail('ayoub2elazhari+hub@gmail.com')).toBe('ayoub2elazhari');
    expect(usernameFromEmail('Ayoub.2Elazhari@gmail.com')).toBe('ayoub.2elazhari');
    expect(usernameFromEmail('a@x.test')).toMatch(/^member-[0-9a-f]{8}$/);
    expect(usernameFromEmail('x'.repeat(60) + '@x.test', '-abc123')).toHaveLength(30);
  });
});
