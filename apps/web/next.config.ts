import type { NextConfig } from 'next';
import { networkInterfaces } from 'os';
import path from 'path';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

// Let the dev server be opened via 127.0.0.1 or this Mac's network IP (teammates on the office Wi-Fi).
const localIps = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4')
  .map((n) => n!.address);

const nextConfig: NextConfig = {
  // lets a production build run next to the dev server (NEXT_DIST_DIR=.next-build)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  allowedDevOrigins: ['127.0.0.1', ...localIps],
  // The browser talks to "/api/*"; Next forwards it to the NestJS API (same origin => the session cookie just works).
  // Self-contained server bundle for the Docker image (node server.js, no node_modules).
  output: 'standalone',
  // Monorepo: trace dependencies from the repository root so the standalone bundle is complete.
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  poweredByHeader: false,
  // Pages hold no data of their own (the API does that, with its own cache), so the browser may keep them:
  // a tap on a tab opens it at once instead of waiting for the server.
  experimental: { staleTimes: { dynamic: 3600, static: 3600 } },
  // What the browser saved from another version of the app is ignored (see lib/saved-cache.ts).
  env: { BUILD_STAMP: String(Date.now()) },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), display-capture=(self), geolocation=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/:path*` }];
  },
};

export default nextConfig;
