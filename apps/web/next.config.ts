import type { NextConfig } from 'next';
import { networkInterfaces } from 'os';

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
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/:path*` }];
  },
};

export default nextConfig;
