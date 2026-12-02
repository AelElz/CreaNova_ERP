import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Script from 'next/script';
import { headers } from 'next/headers';
import { Providers } from '@/components/providers';
import { themeBootScript } from '@/lib/theme';
import './globals.css';

const inter = localFont({ src: '../fonts/inter-latin-variable.woff2', variable: '--font-inter', weight: '100 900', display: 'swap' });
// Amoera (Vampstudio) — CreaNova's accent serif, same file as the website. Confirm the web licence before launch.
const amoera = localFont({ src: '../fonts/amoera-regular.woff2', variable: '--font-amoera', weight: '400', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'CreaNova Hub', template: '%s · CreaNova Hub' },
  description: 'CreaNova & Roll Studio — team deliveries, projects and footage library.',
  applicationName: 'CreaNova Hub',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/logo.svg', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'CreaNova Hub', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // lets the app draw under the notch / home indicator (we pad with safe-area insets)
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1f8f97' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0d0e' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Per-request CSP nonce from src/proxy.ts — lets this one inline script run, and nothing injected.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" className={`${inter.variable} ${amoera.variable}`} suppressHydrationWarning>
      <body>
        <Script id="theme-boot" strategy="beforeInteractive" nonce={nonce}>{themeBootScript}</Script>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
