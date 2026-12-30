'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bell, Database, EyeOff, ScrollText } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { useLogout } from '@/lib/logout';
import { Button } from './ui/button';
import { Card } from './ui/misc';

const POINTS = [
  [Database, 'We keep your profile, your files and messages, what you do in the hub, and when you last opened it.'],
  [Bell, 'Notifications on your phone or computer are your choice. You can turn them on or off at any time.'],
  [EyeOff, 'We do not ask for your location, show advertising or use outside tracking.'],
] as const;

/** Shown instead of the app to anyone who has not accepted the current terms yet. */
export function TermsGate() {
  const qc = useQueryClient();
  const logout = useLogout();
  const [terms, setTerms] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/users/me/terms', { method: 'POST', json: { terms } });
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch (err) {
      toast.error(friendlyError(err));
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-surface px-4 py-10">
      <title>{`${tr('Terms and conditions')} · CreaNova Hub`}</title>
      <Card className="w-full max-w-md p-8 animate-fade-up">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500 text-white shadow-lg shadow-teal-500/25"><ScrollText className="h-6 w-6" /></div>
        <h1 className="headline text-[28px]">{tr('Our terms and your data')}</h1>
        <p className="mt-1 text-base text-muted">{tr('Please read and accept them to keep using the hub.')}</p>
        <ul className="mt-6 space-y-4">
          {POINTS.map(([Icon, text]) => (
            <li key={text} className="flex gap-3 text-base text-ink-2"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" /><span>{tr(text)}</span></li>
          ))}
        </ul>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="flex items-start gap-2.5 text-sm text-ink-2">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required className="mt-0.5 h-4 w-4 shrink-0 accent-teal-500" />
            <span>{tr('I have read and accept the')} <Link href="/terms" target="_blank" className="font-medium text-teal-600 hover:underline">{tr('terms and conditions')}</Link></span>
          </label>
          <Button type="submit" size="lg" loading={loading} className="w-full justify-center">{tr('Accept and continue')} {!loading && <ArrowRight className="h-4 w-4" />}</Button>
          <button type="button" onClick={logout} className="h-10 w-full rounded-xl text-sm font-medium text-muted hover:bg-hover">{tr('Sign out')}</button>
        </form>
      </Card>
    </main>
  );
}
