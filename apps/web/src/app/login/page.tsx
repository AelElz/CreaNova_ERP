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
import { PasswordInput } from '@/components/ui/password-input';
import { AuthBrand } from '@/components/auth-brand';
import { SocialSignIn } from '@/components/social-sign-in';
import { welcomeNext } from '@/components/welcome';
import { tr } from '@/lib/i18n';

/** Reasons the API sends people back here after a Google sign-in that did not work (?error=…). */
const GOOGLE_ERRORS: Record<string, string> = {
  exists: 'This e-mail already has an account with a password. Sign in with the password above.',
  blocked: 'This Google account can’t enter the hub. Ask a studio admin if you need access.',
  google: 'Google sign-in did not finish. Try again.',
};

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
  const [error, setError] = useState(GOOGLE_ERRORS[params.get('error') ?? ''] ?? '');
  const [loading, setLoading] = useState(false);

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
              <Lock className="pointer-events-none absolute z-10 left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
              <PasswordInput autoComplete="current-password" placeholder={tr('Password')} value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-11" required />
            </div>
            <div className="-mt-1 text-right"><Link href="/forgot-password" className="text-sm font-medium text-teal-600 hover:underline">{tr('Forgot password?')}</Link></div>
            {params.get('access') === 'pending' && <p role="status" className="rounded-xl bg-teal-50 px-3.5 py-2.5 text-sm text-teal-700">{tr('Your request is waiting for a studio admin. Once it is approved, sign in with Google again.')}</p>}
            {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-500/15 dark:text-red-300">{tr(error)}</p>}
            <Button type="submit" size="lg" loading={loading} className="w-full justify-center">
              {tr('Continue')} {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs text-faint">
            <span className="h-px flex-1 bg-line" /> {tr('or')} <span className="h-px flex-1 bg-line" />
          </div>
          <SocialSignIn />
          <p className="mt-8 text-center text-sm text-muted">{tr('No account yet?')}</p>
          <Button variant="secondary" size="lg" className="mt-3 w-full justify-center" onClick={() => router.push('/signup')}>
            <UserPlus className="h-4 w-4" /> {tr('Create an account')}
          </Button>
        </div>
      </section>
    </main>
  );
}
