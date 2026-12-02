'use client';
import Link from 'next/link';
import { tr } from '@/lib/i18n';

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-canvas px-6 text-center">
      <title>{`${tr('Page not found')} · CreaNova Hub`}</title>
      <img src="/logo.svg" alt="" className="mb-8 h-12 w-12" />
      <p className="eyebrow text-xl text-teal-600">(404)</p>
      <h1 className="headline mt-1 text-4xl">{tr('This page doesn’t exist')}</h1>
      <p className="mt-2 max-w-sm text-[15px] text-muted">{tr('The link may be old, or the delivery or project was deleted.')}</p>
      <Link href="/" className="mt-8 inline-flex h-11 items-center rounded-full bg-teal-500 px-6 text-[15px] font-medium text-white shadow-sm transition hover:bg-teal-600">{tr('Back to the feed')}</Link>
    </main>
  );
}
