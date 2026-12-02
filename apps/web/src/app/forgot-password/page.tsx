'use client';
import { useState } from 'react';
import { MailCheck, Send } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthCard } from '../auth-layout';
import { tr } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api('/auth/forgot', { method: 'POST', json: { email } });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? tr('Too many attempts — wait a minute and try again.') : tr('Something went wrong. Try again.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title={sent ? tr('Check your e-mail') : tr('Reset your password')} eyebrow={tr('forgot password')}>
      {sent ? (
        <div className="mt-4">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600"><MailCheck className="h-6 w-6" /></div>
          <p className="text-[15px] text-ink-2">{tr('If an account exists for {email}, we’ve sent a link to choose a new password. It works for 1 hour.', { email })}</p>
          <p className="mt-3 text-[13px] text-muted">{tr('Nothing arrived? Check spam, or ask your studio manager to set a temporary password for you.')}</p>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <p className="text-[15px] text-muted">{tr('Enter the e-mail of your studio account and we’ll send you a reset link.')}</p>
          <Input type="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@creanova.ma" className="h-12" />
          {error && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-500/15 dark:text-red-300">{error}</p>}
          <Button type="submit" size="lg" loading={loading} className="w-full justify-center"><Send className="h-4 w-4" /> {tr('Send reset link')}</Button>
        </form>
      )}
    </AuthCard>
  );
}
