import { createECDH, randomBytes } from 'crypto';
import * as webpush from 'web-push';
import { isPushService, PushService } from './push.service';

jest.mock('web-push', () => ({ sendNotification: jest.fn() }));
const send = webpush.sendNotification as jest.Mock;

const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';
const ecdh = createECDH('prime256v1');
const device = { endpoint, keys: { p256dh: ecdh.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') } };

function setup(rows: Record<string, unknown>[] = [], updated = 0) {
  process.env.FIELD_ENCRYPTION_KEYS = `v1:${randomBytes(32).toString('base64')}`;
  process.env.VAPID_PUBLIC_KEY = 'public';
  process.env.VAPID_PRIVATE_KEY = 'private';
  const push = {
    upsert: jest.fn(), findMany: jest.fn().mockResolvedValue(rows),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }), updateMany: jest.fn().mockResolvedValue({ count: updated }),
  };
  const service = new PushService({ pushSubscription: push, notification: { count: jest.fn().mockResolvedValue(3) }, $queryRaw: jest.fn().mockResolvedValue([{ n: 2 }]) } as never);
  return { service, push };
}

/** Registers a device and gives back the row as the database would hold it. */
async function stored() {
  const s = setup();
  await s.service.register('sara', { ...device, accept: true });
  const row = { id: 'd1', ...s.push.upsert.mock.calls[0][0].create };
  s.push.findMany.mockResolvedValue([row]);
  s.push.deleteMany.mockClear();
  return { ...s, row };
}

beforeEach(() => { send.mockReset().mockResolvedValue({ statusCode: 201 }); });

describe('notifications on devices', () => {
  it('only ever calls the browser makers’ push services', () => {
    expect(isPushService(endpoint)).toBe(true);
    expect(isPushService('https://web.push.apple.com/QGuQ')).toBe(true);
    expect(isPushService('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushService('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://redis:6379/', 'https://169.254.169.254/', 'https://fcm.googleapis.com.evil.test/x',
      'https://evil.test/fcm.googleapis.com', 'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'nonsense']) expect(isPushService(bad)).toBe(false);
  });

  it('refuses an address that is not a push service', async () => {
    const { service, push } = setup();
    await expect(service.register('sara', { ...device, endpoint: 'https://localhost/x', accept: true })).rejects.toThrow('not supported');
    expect(push.upsert).not.toHaveBeenCalled();
  });

  it('stores the address encrypted', async () => {
    const { row } = await stored();
    expect(JSON.stringify(row)).not.toContain('fcm.googleapis.com');
    expect(row.userId).toBe('sara');
  });

  it('checking in never turns a device on, and releases one that someone else used', async () => {
    const { service, push } = setup();
    expect(await service.register('omar', device)).toEqual({ on: false });
    expect(push.upsert).not.toHaveBeenCalled();
    expect(push.deleteMany.mock.calls[0][0].where.userId).toEqual({ not: 'omar' });
  });

  it('sends the title and link, never the text of the message', async () => {
    const { service } = await stored();
    const n = { title: 'Omar sent you a message', body: 'the secret text', link: '/chat/1' };
    expect(await service.send('sara', n)).toBe(1);
    expect(send.mock.calls[0][0]).toEqual(device);
    expect(JSON.parse(send.mock.calls[0][1])).toEqual({ title: n.title, link: '/chat/1', unread: 5 });
  });

  it('forgets a device that is gone, keeps it after a passing failure, and never throws', async () => {
    const { service, push, row } = await stored();
    send.mockRejectedValueOnce(Object.assign(new Error('busy'), { statusCode: 503 }));
    expect(await service.send('sara', { title: 'x' })).toBe(0);
    expect(push.deleteMany).not.toHaveBeenCalled();
    row.acceptedAt = new Date(Date.now() - 24 * 3600 * 1000);
    send.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
    expect(await service.send('sara', { title: 'x' })).toBe(0);
    expect(push.deleteMany).toHaveBeenCalledWith({ where: { id: 'd1' } });
  });

  it('tries a brand-new device again when Google calls it gone, and never forgets it', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    try {
      const { service, push } = await stored();
      const gone = Object.assign(new Error('gone'), { statusCode: 410 });
      send.mockRejectedValueOnce(gone);
      const first = service.send('sara', { title: 'x' });
      await jest.advanceTimersByTimeAsync(5000);
      expect(await first).toBe(1);
      send.mockRejectedValueOnce(gone).mockRejectedValueOnce(gone);
      const second = service.send('sara', { title: 'x' });
      await jest.advanceTimersByTimeAsync(5000);
      expect(await second).toBe(0);
      expect(push.deleteMany).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('does nothing without keys', async () => {
    const { service, push } = setup();
    delete process.env.VAPID_PRIVATE_KEY;
    expect(service.publicKey).toBeNull();
    expect(await service.send('sara', { title: 'x' })).toBe(0);
    expect(push.findMany).not.toHaveBeenCalled();
  });
});
