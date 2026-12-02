import { ConflictException, ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { google } from 'googleapis';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';

const random = () => randomBytes(32).toString('base64url');
/** Advertise Google sign-in only when the complete OAuth client is configured. */
export function googleEnabled() {
  return process.env.GOOGLE_AUTH_ENABLED === 'true' && !!process.env.GOOGLE_CLIENT_ID &&
    !!process.env.GOOGLE_CLIENT_SECRET && !!process.env.GOOGLE_CALLBACK_URL;
}

@Injectable()
export class GoogleLoginService {
  constructor(private redis: RedisService, private db: PrismaService) {}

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
    if (await this.db.user.findUnique({ where: { email } })) throw new ConflictException('Use your existing account sign-in');
    const request = await this.db.accessRequest.upsert({ where: { subject: claims.sub },
      create: { subject: claims.sub, email, name: claims.name || email }, update: { email, name: claims.name || email } });
    if (request.rejected) throw new ForbiddenException();
    return null;
  }
}
