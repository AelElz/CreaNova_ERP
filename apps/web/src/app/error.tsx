'use client';
import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-[70svh] flex-col items-center justify-center px-6 text-center">
      <title>Something went wrong · CreaNova Hub</title>
      <p className="eyebrow text-xl text-orange-500">(oops)</p>
      <h1 className="headline mt-1 text-3xl">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-[15px] text-muted">The page hit an error. Try again — if it keeps happening, tell your studio manager what you were doing.</p>
      <div className="mt-8 flex gap-2">
        <button onClick={reset} className="inline-flex h-11 items-center rounded-full bg-teal-500 px-6 text-[15px] font-medium text-white transition hover:bg-teal-600">Try again</button>
        <a href="/" className="inline-flex h-11 items-center rounded-full bg-surface px-6 text-[15px] font-medium text-ink transition hover:bg-line">Back to the feed</a>
      </div>
    </main>
  );
}
