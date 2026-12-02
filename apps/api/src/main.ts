import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, Logger } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { raw } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { RedisIoAdapter } from './common/redis-io.adapter';
import { csrfConfig, csrfMiddleware } from './security/csrf';

// BigInt (file sizes) -> JSON number
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function () {
  return Number(this);
};

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const prod = process.env.NODE_ENV === 'production';
  // Behind nginx: trust its X-Forwarded-* headers (real client IP for rate limits, https for Secure cookies).
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // HSTS makes browsers force https:// on the host — on "localhost" that breaks every
      // local site in Chrome. Only send it in production (behind HTTPS on the VPS).
      hsts: prod ? { maxAge: 63072000, includeSubDomains: true, preload: true } : false,
      // The API only serves JSON and media: forbid it from ever being rendered as a page.
      contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], sandbox: [] } },
    }),
  );
  app.use(cookieParser());
  // CSRF: every POST/PUT/PATCH/DELETE must carry the token from GET /auth/csrf (see security/csrf.ts).
  app.use(csrfMiddleware(csrfConfig()));
  // Chunked uploads send raw bytes (8 MB pieces)
  app.use('/uploads', raw({ type: 'application/octet-stream', limit: '16mb' }));
  // WEB_ORIGIN may list several origins (comma separated). In development we also accept the
  // web app opened via 127.0.0.1 or a private network IP (office Wi-Fi) on port 3000.
  const allowed = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',').map((s) => s.trim());
  const devOrigin = /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):3000$/;
  const corsOrigin = (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => cb(null, !origin || allowed.includes(origin) || (!prod && devOrigin.test(origin)));
  app.enableCors({ origin: corsOrigin, credentials: true });
  // Real-time chat over Socket.IO, shared through Redis
  const io = new RedisIoAdapter(app, corsOrigin);
  io.connectToRedis();
  app.useWebSocketAdapter(io);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  Logger.log(`API ready on http://localhost:${port}`, 'Bootstrap');
}
bootstrap();
