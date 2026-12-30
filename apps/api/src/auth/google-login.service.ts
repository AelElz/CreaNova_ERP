import { ConflictException, ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { User } from '@prisma/client';
import { google } from 'googleapis';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

const random = () => randomBytes(32).toString('base64url');

/** The part of an e-mail before the @ (without a "+tag"): the name a new member starts with. */
export function nameFromEmail(email: string) {
  return email.split('@')[0].split('+')[0].slice(0, 40);
}

/** A valid profile username made from the e-mail name. `suffix` keeps it unique when the plain one is taken. */
export function usernameFromEmail(email: string, suffix = '') {
  const base = nameFromEmail(email).toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30 - suffix.length);
  const name = base + suffix;
  return name.length >= 3 ? name : 'member-' + randomBytes(4).toString('hex');
}
/** Advertise Google sign-in only when the complete OAuth client is configured. */
export function googleEnabled() {
  return process.env.GOOGLE_AUTH_ENABLED === 'true' && !!process.env.GOOGLE_CLIENT_ID &&
    !!process.env.GOOGLE_CLIENT_SECRET && !!process.env.GOOGLE_CALLBACK_URL;
}

@Injectable()
export class GoogleLoginService {
  constructor(private redis: RedisService, private db: PrismaService, private notifications: NotificationsService) {}

  private client() {
    if (!googleEnabled()) throw new ServiceUnavailableException('Google sign-in is unavailable');
    return new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_CALLBACK_URL);
  }

  async start() {
    const client = this.client();
    const state = random(), binding = random(), verifier = random(), nonce = random();
    await this.redis.client.set('google:flow:' + binding + ':' + state, JSON.stringify({ verifier, nonce }), 'EX', 600);
    const url = client.generateAuthUrl({ scope: ['openid', 'email', 'profile'], state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' as any,
      nonce, prompt: 'select_account' });
    return { binding, url };
  }

  /** The member who signed in, or null when they still wait for an admin. */
  async finish(binding: unknown, state: unknown, code: unknown) {
    const client = this.client();
    if (![binding, state].every(v => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)) ||
      typeof code !== 'string' || !code || code.length > 4096) throw new UnauthorizedException();
    const flow = await this.redis.client.getdel('google:flow:' + binding + ':' + state);
    if (!flow) throw new UnauthorizedException();
    const { verifier, nonce } = JSON.parse(flow);
    const claims = await (async () => {
      try {
        const { tokens } = await client.getToken({ code, codeVerifier: verifier });
        if (!tokens.id_token) throw new Error();
        return (await client.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID })).getPayload();
      } catch { throw new UnauthorizedException('Google verification failed'); }
    })();
    if (!claims?.sub || claims.email_verified !== true || !claims.email || (claims as {nonce?: string}).nonce !== nonce) throw new UnauthorizedException();
    const domains = (process.env.GOOGLE_ALLOWED_DOMAINS || '').toLowerCase().split(',').map(d => d.trim()).filter(Boolean);
    if (domains.length && !domains.includes(claims.hd?.toLowerCase() ?? '')) throw new ForbiddenException();
    const email = claims.email.toLowerCase();
    const user = await this.db.user.findUnique({ where: { googleId: claims.sub } });
    if (user) {
      if (!user.isActive) throw new ForbiddenException();
      return user;
    }
    const request = await this.db.accessRequest.findUnique({ where: { subject: claims.sub } });
    if (request?.rejected) throw new ForbiddenException(); // an admin refused this person
    const existing = await this.db.user.findUnique({ where: { email } });
    if (!existing) return this.requestAccess(claims.sub, email, !request);
    // Google only vouches for the current owner of Gmail and Workspace (hd) addresses. For any other
    // address, linking could hand the account to someone who owned that e-mail in the past.
    if (!email.endsWith('@gmail.com') && !claims.hd) throw new ConflictException('Use your existing account sign-in');
    return this.link(existing, claims.sub);
  }

  /** Same e-mail as a password account: add Google to it. The password keeps working. */
  private async link(user: User, subject: string) {
    if (!user.isActive) throw new ForbiddenException();
    const { count } = await this.db.user.updateMany({ where: { id: user.id, googleId: null }, data: { googleId: subject } });
    if (!count) throw new ConflictException('Another Google account is already linked'); // never replace a link
    await this.db.accessRequest.deleteMany({ where: { subject } });
    await this.db.activity.create({ data: { userId: user.id, action: 'auth.google_linked', entityId: user.id } });
    return user;
  }

  /**
   * First Google sign-in: file a request that an admin approves under "Signup approvals", because
   * members can see the studio's projects, files and chat. The person sets up a profile afterwards.
   */
  private async requestAccess(subject: string, email: string, isNew: boolean) {
    // They already filled in the sign-up form: one request per person is enough.
    if (await this.db.accessRequest.findFirst({ where: { email, passwordHash: { not: null } } })) return null;
    const name = nameFromEmail(email);
    await this.db.accessRequest.upsert({ where: { subject }, create: { subject, email, name }, update: { email, name } });
    if (isNew) await this.notifications.notifyAdmins({ type: 'ACCESS_REQUEST', title: `${name} asks to join the hub`, body: email, link: '/admin/access' });
    return null;
  }
}
