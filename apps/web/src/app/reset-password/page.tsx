'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { AuthCard } from '../auth-layout';

export default function ResetPasswordPage() {
  return <Suspense><Reset /></Suspense>;
}

function Reset() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== again) return setError('The two passwords are different.');
    setLoading(true);
    setError('');
    try {
      await api('/auth/reset', { method: 'POST', json: { token, password } });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <AuthCard title="Link incomplete" eyebrow="reset password">
        <p className="mt-4 text-[15px] text-muted">Open the full link from your e-mail, or <Link href="/forgot-password" className="font-medium text-teal-600 hover:underline">ask for a new one</Link>.</p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={done ? 'Password changed' : 'Choose a new password'} eyebrow="reset password">
      {done ? (
        <div className="mt-4">
          <CheckCircle2 className="mb-3 h-10 w-10 text-emerald-500" />
          <p className="text-[15px] text-ink-2">You can sign in with your new password now.</p>
          <Link href="/login"><Button size="lg" className="mt-5 w-full justify-center">Sign in</Button></Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Field label="New password" hint="At least 8 characters."><Input type="password" autoFocus required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="New password again"><Input type="password" required minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" /></Field>
          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-500/15 dark:text-red-300">{error}</p>}
          <Button type="submit" size="lg" loading={loading} className="w-full justify-center"><KeyRound className="h-4 w-4" /> Save new password</Button>
        </form>
      )}
    </AuthCard>
  );
}
