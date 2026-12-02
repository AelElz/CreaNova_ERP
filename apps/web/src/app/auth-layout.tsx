import type { ReactNode } from 'react';
import Link from 'next/link';
import { tr } from '@/lib/i18n';

/** Centered card used by the forgot / reset password pages. */
export function AuthCard({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-surface px-4 py-10">
      <title>{`${title} · CreaNova Hub`}</title>
      <div className="w-full max-w-sm animate-fade-up">
        <Link href="/login" className="mb-8 flex items-center gap-2.5">
          <img src="/logo.svg" alt="" className="h-9 w-9" />
          <span className="text-lg font-semibold tracking-tight">CreaNova Hub</span>
        </Link>
        <div className="rounded-3xl border border-line/60 bg-card p-7 shadow-card">
          <p className="eyebrow text-[15px] text-teal-600">{eyebrow}</p>
          <h1 className="headline text-[26px]">{title}</h1>
          {children}
        </div>
        <p className="mt-6 text-center text-[13px] text-muted"><Link href="/login" className="font-medium text-teal-600 hover:underline">{tr('Back to sign in')}</Link></p>
      </div>
    </main>
  );
}
