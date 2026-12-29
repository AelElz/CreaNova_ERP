'use client';
import { clearSaved } from '@/lib/saved-cache';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Lock, Mail, UserPlus } from 'lucide-react';
import { api, ApiError, friendlyError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthBrand } from '@/components/auth-brand';
import { welcomeNext } from '@/components/welcome';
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

  function enter() {
    const next = params.get('next');
    const destination = next && next.startsWith('/') ? new URL(next, window.location.origin) : null;
    const resume = destination?.origin === window.location.origin && !['/', '/login'].includes(destination.pathname);
    router.replace(resume && destination ? destination.pathname + destination.search + destination.hash : '/');
  }

  // Still signed in on this browser: go straight in instead of asking for the password again.
  useEffect(() => {
    api('/auth/me').then(() => { qc.removeQueries(); enter(); }).catch(clearSaved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { first } = await api<{ first: boolean }>('/auth/login', { method: 'POST', json: { identifier, password } });
      welcomeNext(first);
      clearSaved();
      qc.removeQueries(); // drop any cached "not signed in" answer
      enter();
    } catch (err) {
      setError(err instanceof ApiError && err.status > 0 && err.status < 500 ? tr(err.message) : friendlyError(err));
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <title>{`${tr('Sign in')} · CreaNova Hub`}</title>
      <AuthBrand />

      {/* Form side — white */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm animate-fade-up">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <img src="/logo.svg" alt="" className="h-10 w-10" />
            <span className="text-lg font-semibold tracking-tight">CreaNova Hub</span>
          </div>
          <h2 className="headline text-[32px]">{tr('Sign in')}</h2>
          <p className="mt-1 text-base text-muted">{tr('Welcome back. Use your studio account.')}</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
              <Input autoFocus autoComplete="username" placeholder={tr('E-mail or username')} value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="h-12 pl-11" required />
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
              <Input type="password" autoComplete="current-password" placeholder={tr('Password')} value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-11" required />
            </div>
            <div className="-mt-1 text-right"><Link href="/forgot-password" className="text-sm font-medium text-teal-600 hover:underline">{tr('Forgot password?')}</Link></div>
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
            onClick={() => { welcomeNext(false); window.location.href = '/api/auth/google'; }}
            title={google ? undefined : tr('Coming soon')}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
            {tr('Continue with Google')} {!google && <span className="text-xs text-faint">· {tr('soon')}</span>}
          </Button>
          <p className="mt-8 text-center text-sm text-muted">{tr('No account yet?')}</p>
          <Button variant="secondary" size="lg" className="mt-3 w-full justify-center" onClick={() => router.push('/signup')}>
            <UserPlus className="h-4 w-4" /> {tr('Create an account')}
          </Button>
        </div>
      </section>
    </main>
  );
}
