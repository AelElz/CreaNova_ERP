'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Clapperboard, FolderKanban, Lock, Mail, Sparkles, UploadCloud } from 'lucide-react';
import { api, ApiError, friendlyError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { tr } from '@/lib/i18n';

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function Login() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [google, setGoogle] = useState(false);

  useEffect(() => {
    api<{ google: boolean }>('/auth/providers').then((p) => setGoogle(p.google)).catch(() => undefined);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await api<{ user: { role: string } }>('/auth/login', { method: 'POST', json: { identifier, password } });
      qc.removeQueries(); // drop any cached "not signed in" answer
      const next = params.get('next');
      const home = user.role === 'ADMIN' ? '/admin' : '/';
      const destination = next && next.startsWith('/') ? new URL(next, window.location.origin) : null;
      const resume = destination?.origin === window.location.origin && !['/', '/login'].includes(destination.pathname);
      router.replace(resume && destination ? destination.pathname + destination.search + destination.hash : home);
    } catch (err) {
      setError(err instanceof ApiError && err.status > 0 && err.status < 500 ? err.message : friendlyError(err));
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <title>{`${tr('Sign in')} · CreaNova Hub`}</title>
      {/* Brand side — 30% teal */}
      <section className="brand-sidebar relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-[26rem] w-[26rem] rounded-full bg-teal-900/30 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <img src="/logo-white.svg" alt="" className="h-10 w-10" />
          <span className="text-lg font-semibold tracking-tight">CreaNova <span className="font-normal text-white/80">& Roll Studio</span></span>
        </div>
        <div className="relative my-auto max-w-md">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[13px] font-medium backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-[#fcdccd]" /> {tr('Team Hub')}
          </p>
          <h1 className="headline text-5xl leading-[1.05]">
            {tr('Every edit.')}<br />{tr('Every shoot.')}<br /><span className="eyebrow font-normal text-[#fcdccd]">{tr('One place.')}</span>
          </h1>
          <p className="mt-5 text-[17px] leading-relaxed text-white/90">
            {tr('Post your deliveries, keep your footage organised and let the whole studio see the latest work — no more lost Drive links.')}
          </p>
          <ul className="mt-10 space-y-4 text-[15px]">
            {[
              [UploadCloud, 'Upload once — it lands in the right Drive folder'],
              [Clapperboard, 'A live feed of every video pushed today'],
              [FolderKanban, 'Projects, versions and reviews, all tracked'],
            ].map(([Icon, text], i) => {
              const I = Icon as typeof UploadCloud;
              return (
                <li key={i} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><I className="h-[18px] w-[18px]" /></span>
                  {tr(text as string)}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative text-[13px] text-white/70">© {new Date().getFullYear()} CreaNova & Roll Studio</p>
      </section>

      {/* Form side — white */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm animate-fade-up">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <img src="/logo.svg" alt="" className="h-10 w-10" />
            <span className="text-lg font-semibold tracking-tight">CreaNova Hub</span>
          </div>
          <h2 className="headline text-[32px]">{tr('Sign in')}</h2>
          <p className="mt-1 text-[15px] text-muted">{tr('Welcome back. Use your studio account.')}</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
              <Input autoFocus autoComplete="username" placeholder={tr('E-mail or username')} value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="h-12 pl-11" required />
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
              <Input type="password" autoComplete="current-password" placeholder={tr('Password')} value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-11" required />
            </div>
            <div className="-mt-1 text-right"><Link href="/forgot-password" className="text-[13px] font-medium text-teal-600 hover:underline">{tr('Forgot password?')}</Link></div>
            {params.get('access') === 'pending' && <p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-700">Your request is awaiting admin approval. Sign in with Google again after approval.</p>}
            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-500/15 dark:text-red-300">{error}</p>}
            <Button type="submit" size="lg" loading={loading} className="w-full justify-center">
              {tr('Continue')} {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-faint">
            <span className="h-px flex-1 bg-line" /> {tr('or')} <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            variant="outline"
            size="lg"
            className="w-full justify-center"
            disabled={!google}
            onClick={() => (window.location.href = '/api/auth/google')}
            title={google ? undefined : tr('Coming soon')}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
            {tr('Continue with Google')} {!google && <span className="text-xs text-faint">· {tr('soon')}</span>}
          </Button>
          <p className="mt-8 text-center text-[13px] text-muted">{tr('No account yet? Ask your studio manager to create one.')}</p>
        </div>
      </section>
    </main>
  );
}
