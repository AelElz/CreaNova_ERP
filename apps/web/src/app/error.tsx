'use client';
import { useEffect, useState } from 'react';
import { tr } from '@/lib/i18n';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  // A short reference people can pass to the studio admin, matching the server log when there is one.
  const [ref] = useState(() => digest?.slice(0, 8) ?? Math.random().toString(36).slice(2, 8).toUpperCase());
  const [copied, setCopied] = useState(false);
  // The hub was updated while this page was open, so its old files are gone: load the new version, once.
  const outdated = error instanceof Error && (error.name === 'ChunkLoadError' || /Loading (CSS )?chunk/i.test(error.message));
  useEffect(() => {
    if (!outdated) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem('cnh-reloaded')) < 60_000) return;
      sessionStorage.setItem('cnh-reloaded', String(Date.now()));
    } catch { return; }
    window.location.reload();
  }, [outdated]);
  useEffect(() => {
    console.error(`[ref ${ref}]`, error);
  }, [error, ref]);

  const copy = () => {
    const page = typeof window !== 'undefined' ? window.location.pathname : '';
    navigator.clipboard?.writeText(`CreaNova Hub error · ref ${ref} · page ${page} · ${new Date().toISOString()}`).then(() => setCopied(true));
  };

  return (
    <main className="flex min-h-[70svh] flex-col items-center justify-center px-6 text-center">
      <title>{`${tr('Something went wrong')} · CreaNova Hub`}</title>
      <h1 className="headline mt-1 text-3xl">{tr('This page hit a snag')}</h1>
      <p className="mt-2 max-w-sm text-base text-muted">
        {tr('Anything already saved is safe — deliveries, files and messages aren’t affected. Try again, and if it keeps happening send the reference below to your studio admin.')}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <button onClick={() => retry()} className="inline-flex h-11 items-center rounded-full bg-teal-500 px-6 text-base font-medium text-white transition hover:bg-teal-600">{tr('Try again')}</button>
        <a href="/" className="inline-flex h-11 items-center rounded-full bg-surface px-6 text-base font-medium text-ink transition hover:bg-line">{tr('Back to the feed')}</a>
      </div>
      <button onClick={copy} className="mt-6 rounded-full px-3 py-1 text-sm text-muted transition hover:bg-surface hover:text-ink">
        {tr('Reference')} <span className="font-mono font-semibold text-ink-2">{ref}</span> · {copied ? tr('copied') : tr('copy details')}
      </button>
    </main>
  );
}
