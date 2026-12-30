'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { User } from '@/lib/types';
import { Button } from './ui/button';
import { Field, Input } from './ui/input';
import { Card } from './ui/misc';
import { welcomeNext } from './welcome';
import { tr } from '@/lib/i18n';

/** Shown instead of the app at the first sign-in of an approved Google member, until they have set up a profile. */
export function ProfileGate({ user }: { user: User }) {
  const qc = useQueryClient();
  const [firstName, setFirstName] = useState(user.name.slice(0, 40)); // starts as the name part of their e-mail, unless the admin changed it
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState(user.username);
  const [jobTitle, setJobTitle] = useState(user.jobTitle ?? '');
  const [terms, setTerms] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/users/me/profile', { method: 'POST', json: { firstName, lastName, username, jobTitle, terms } });
      welcomeNext(true);
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch (err) {
      toast.error(friendlyError(err));
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-surface px-4 py-10">
      <title>{`${tr('Create your profile')} · CreaNova Hub`}</title>
      <Card className="w-full max-w-md p-8 animate-fade-up">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500 text-white shadow-lg shadow-teal-500/25"><UserPlus className="h-6 w-6" /></div>
        <h1 className="headline text-[28px]">{tr('Create your profile')}</h1>
        <p className="mt-1 break-words text-base text-muted">{tr('You are signed in as {email}. This is how the team will see you.', { email: user.email })}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr('First name')}><Input autoFocus value={firstName} onChange={(e) => setFirstName(e.target.value)} required maxLength={40} autoComplete="given-name" /></Field>
            <Field label={tr('Last name (optional)')}><Input value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={39} autoComplete="family-name" /></Field>
          </div>
          <Field label={tr('Username')} hint={tr('3–30 lowercase letters, digits, dots, underscores or hyphens')}>
            <Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} required pattern="[a-z0-9._\-]{3,30}" maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </Field>
          <Field label={tr('Job title (optional)')}><Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={80} placeholder={tr('Video editor, videographer…')} /></Field>
          <label className="flex items-start gap-2.5 text-sm text-ink-2">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required className="mt-0.5 h-4 w-4 shrink-0 accent-teal-500" />
            <span>{tr('I have read and accept the')} <Link href="/terms" target="_blank" className="font-medium text-teal-600 hover:underline">{tr('terms and conditions')}</Link></span>
          </label>
          <Button type="submit" size="lg" loading={loading} className="w-full justify-center">{tr('Save and continue')} {!loading && <ArrowRight className="h-4 w-4" />}</Button>
        </form>
      </Card>
    </main>
  );
}
