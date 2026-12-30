import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { NotificationType, PushSubscription } from '@prisma/client';
import { createHash } from 'node:crypto';
import * as webpush from 'web-push';
import { unreadMessages } from '../common/unread-messages';
import { PrismaService } from '../prisma/prisma.service';
import { FieldCrypto } from '../security/field-crypto';
import type { PushDeviceDto } from './push.dto';

/** The bell is for the studio's work. Conversations have their own tab and go straight to people's devices. */
export const CHAT_TYPES: NotificationType[] = ['DIRECT_MESSAGE', 'MESSAGE_MENTION', 'CALL'];

const CONTEXT = 'PushSubscription.data';
const MAX_DEVICES = 10;
/** Same as a session: a device where the hub was not opened for this long gets nothing any more. */
const FORGET_AFTER_MS = 90 * 24 * 3600 * 1000;
/** Google answers "gone" for some addresses in their first seconds, then accepts them. Never forget a device this new. */
const NEW_FOR_MS = 10 * 60 * 1000;
const RETRY_AFTER_MS = 5000;
/** The browser makers' push services. The address comes from the browser, so never call anything else. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export function isPushService(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Notifications on phones and computers, also when the hub is closed (Web Push).
 * One row = one device whose owner accepted. The device's address is stored encrypted, and what we
 * send is only the title ("Sara sent you a message"), never the text of a message or comment.
 */
@Injectable()
export class PushService {
  private log = new Logger('Push');
  private crypto = FieldCrypto.fromEnv();

  constructor(private prisma: PrismaService) {}

  /** The public half of the server's key pair, or null when push is not set up. */
  get publicKey() {
    return (process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY) || null;
  }

  private get vapidDetails() {
    const origin = (process.env.WEB_ORIGIN ?? '').split(',')[0].trim();
    return {
      subject: process.env.VAPID_SUBJECT || (origin.startsWith('https://') ? origin : 'mailto:hub@example.com'),
      publicKey: process.env.VAPID_PUBLIC_KEY!,
      privateKey: process.env.VAPID_PRIVATE_KEY!,
    };
  }

  /** Turns a device on (`accept`), or checks in from one that already is. Answers whether it is on for this person. */
  async register(userId: string, { endpoint, keys, accept }: PushDeviceDto) {
    if (!this.publicKey) throw new ServiceUnavailableException('Notifications are not set up on this server');
    if (!isPushService(endpoint)) throw new BadRequestException('This browser’s notification service is not supported');
    const endpointHash = sha256(endpoint);
    const now = new Date();
    if (!accept) {
      // Never turns anything on. A device that still belongs to someone who used it before is released.
      await this.prisma.pushSubscription.deleteMany({ where: { endpointHash, userId: { not: userId } } });
      const { count } = await this.prisma.pushSubscription.updateMany({ where: { endpointHash, userId }, data: { lastSeenAt: now } });
      return { on: count > 0 };
    }
    const data = this.crypto.encrypt(JSON.stringify({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }), CONTEXT);
    const row = { userId, data, acceptedAt: now, lastSeenAt: now };
    await this.prisma.pushSubscription.upsert({ where: { endpointHash }, create: { endpointHash, ...row }, update: row });
    const old = await this.prisma.pushSubscription.findMany({ where: { userId }, orderBy: { lastSeenAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
    if (old.length) await this.prisma.pushSubscription.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return { on: true };
  }

  async remove(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpointHash: sha256(endpoint) } });
  }

  /** Sends to every device of one person. Never throws: a push that fails must not break what caused it. */
  async send(userId: string, n: { title: string; link?: string | null }) {
    if (!this.publicKey) return 0;
    try {
      const devices = await this.prisma.pushSubscription.findMany({ where: { userId, lastSeenAt: { gte: new Date(Date.now() - FORGET_AFTER_MS) } } });
      if (!devices.length) return 0;
      const [bell, messages] = await Promise.all([
        this.prisma.notification.count({ where: { recipientId: userId, readAt: null, type: { notIn: CHAT_TYPES } } }),
        unreadMessages(this.prisma, userId),
      ]);
      const payload = JSON.stringify({ title: n.title.slice(0, 160), link: n.link ?? '/inbox', unread: bell + messages });
      const sent = await Promise.all(devices.map((d) => this.deliver(d, payload)));
      return sent.filter(Boolean).length;
    } catch (e) {
      this.log.warn(`push failed: ${(e as Error).message}`);
      return 0;
    }
  }

  private async deliver(device: PushSubscription, payload: string, retry = true): Promise<boolean> {
    try {
      const target = JSON.parse(this.crypto.decrypt(device.data, CONTEXT)) as webpush.PushSubscription;
      await webpush.sendNotification(target, payload, { vapidDetails: this.vapidDetails, TTL: 24 * 3600, urgency: 'high', timeout: 10_000 });
      return true;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // Gone: the app was removed or the person switched notifications off in the phone's settings.
      if (status === 404 || status === 410) {
        if (Date.now() - device.acceptedAt.getTime() < NEW_FOR_MS) {
          if (!retry) return false;
          await new Promise((done) => setTimeout(done, RETRY_AFTER_MS));
          return this.deliver(device, payload, false);
        }
        await this.prisma.pushSubscription.deleteMany({ where: { id: device.id } });
        this.log.log(`device gone (${status}), forgotten`);
      } else this.log.warn(`push not delivered (${status ?? (e as Error).message})`); // never log the device's address
      return false;
    }
  }
}
