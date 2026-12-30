'use client';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { User } from '@/lib/types';
import { Button } from './ui/button';
import { Field } from './ui/input';
import { PasswordInput } from './ui/password-input';
import { Card } from './ui/misc';
import { tr } from '@/lib/i18n';

/** Shown instead of the app until a new account (or an admin-reset one) picks its own password. */
export function PasswordGate({ user }: { user: User }) {
  const qc = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== again) return toast.error(tr('The two new passwords are different'));
    setLoading(true);
    try {
      await api('/auth/change-password', { method: 'POST', json: { current, next } });
      toast.success(tr('Password saved — welcome to CreaNova Hub!'));
      qc.invalidateQueries({ queryKey: ['me'] });
    } catch (err) {
      toast.error(friendlyError(err));
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-surface px-4 py-10">
      <title>{`${tr('Choose your password')} · CreaNova Hub`}</title>
      <Card className="w-full max-w-md p-8 animate-fade-up">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500 text-white shadow-lg shadow-teal-500/25"><ShieldCheck className="h-6 w-6" /></div>
        <p className="eyebrow text-base text-teal-600">{tr('welcome, {name}', { name: user.name.split(' ')[0] })}</p>
        <h1 className="headline text-[28px]">{tr('Choose your own password')}</h1>
        <p className="mt-1 text-base text-muted">{tr('Your account was set up with a temporary password. Pick a personal one to continue — nobody else, admins included, will ever see it.')}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label={tr('Temporary password')}><PasswordInput value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" /></Field>
          <Field label={tr('New password')} hint={tr('At least 8 characters.')}><PasswordInput value={next} onChange={(e) => setNext(e.target.value)} minLength={8} required autoComplete="new-password" /></Field>
          <Field label={tr('New password again')}><PasswordInput value={again} onChange={(e) => setAgain(e.target.value)} minLength={8} required autoComplete="new-password" /></Field>
          <Button type="submit" size="lg" loading={loading} className="w-full justify-center"><KeyRound className="h-4 w-4" /> {tr('Save and continue')}</Button>
        </form>
      </Card>
    </main>
  );
}
