'use client';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, KeyRound, Languages, Monitor, Moon, Palette, Sun, UserRound } from 'lucide-react';
import { type Lang, tr, useLang } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { api, upload, friendlyError } from '@/lib/api';
import { useMe } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { PushSettings } from '@/components/push-notifications';
import { PasswordInput } from '@/components/ui/password-input';
import { Avatar, Card, PageHeader, SectionTitle } from '@/components/ui/misc';

export default function SettingsPage() {
  const me = useMe();
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(me.name);
  const [jobTitle, setJobTitle] = useState(me.jobTitle ?? '');
  const [bio, setBio] = useState(me.bio ?? '');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const { pref, setPref } = useTheme();
  const { lang, setLang } = useLang();

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      qc.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title={tr('Settings')} subtitle={tr('Your profile, password and language.')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <SectionTitle icon={<UserRound />}>{tr('Profile')}</SectionTitle>
          <div className="mb-6 flex items-center gap-4">
            <Avatar user={me} size={72} />
            <Button variant="outline" size="sm" loading={busy === 'avatar'} onClick={() => file.current?.click()}><Camera className="h-4 w-4" /> {tr('Change photo')}</Button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const form = new FormData();
              form.append('file', f);
              run('avatar', () => upload('/users/me/avatar', form), tr('Photo updated'));
            }} />
          </div>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run('profile', () => api('/users/me', { method: 'PATCH', json: { name, jobTitle, bio } }), tr('Profile saved')); }}>
            <Field label={tr('Full name')}><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
            <Field label={tr('Job title')}><Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder={tr('Video editor, videographer…')} /></Field>
            <Field label={tr('Bio')} hint={tr('Shown on your portfolio.')}><Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} /></Field>
            <Button type="submit" loading={busy === 'profile'}>{tr('Save profile')}</Button>
          </form>
        </Card>
        <Card className="self-start p-6">
          <SectionTitle icon={<KeyRound />}>{tr('Password')}</SectionTitle>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run('pw', () => api('/auth/change-password', { method: 'POST', json: { current, next } }), tr('Password changed')).then(() => { setCurrent(''); setNext(''); }); }}>
            <Field label={tr('Current password')}><PasswordInput value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" /></Field>
            <Field label={tr('New password')} hint={tr('At least 8 characters.')}><PasswordInput value={next} onChange={(e) => setNext(e.target.value)} minLength={8} required autoComplete="new-password" /></Field>
            <Button type="submit" loading={busy === 'pw'}>{tr('Change password')}</Button>
          </form>
          <p className="mt-5 rounded-2xl bg-surface p-4 text-sm text-muted">{tr('Nobody can see your password, not even admins. They can only set a new one for you.')}</p>
        </Card>
        <PushSettings />
        <Card className="p-6 lg:col-span-2">
          <SectionTitle icon={<Palette />}>{tr('Appearance')}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-3">
            {([['light', 'Light', Sun, 'Bright and clean'], ['dark', 'Dark', Moon, 'Easy on the eyes in the edit room'], ['system', 'Match my device', Monitor, 'Follows your Mac or phone']] as const).map(([k, l, I, d]) => (
              <button key={k} onClick={() => setPref(k)} className={cn('flex items-start gap-3 rounded-2xl border p-4 text-left transition', pref === k ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-500/20' : 'border-line hover:bg-surface')}>
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', pref === k ? 'bg-teal-500 text-white' : 'bg-surface text-muted')}><I className="h-[18px] w-[18px]" /></span>
                <span><span className="block text-sm font-semibold">{tr(l)}</span><span className="block text-xs text-muted">{tr(d)}</span></span>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-6 lg:col-span-2">
          <SectionTitle icon={<Languages />}>{tr('Language')}</SectionTitle>
          <p className="-mt-2 mb-4 text-sm text-muted">{tr('Choose the language of the hub. Only you see this choice, and it is saved on this device.')}</p>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={tr('Language')}>
            {([['en', 'English', 'EN', 'The hub in English'], ['fr', 'Français', 'FR', 'Le hub en français']] as const).map(([k, l, code, d]) => (
              <button key={k} role="radio" aria-checked={lang === k} lang={k} onClick={() => { if (lang === k) return; setLang(k as Lang); toast.success(k === 'fr' ? 'Langue : français' : 'Language: English'); }}
                className={cn('flex items-start gap-3 rounded-2xl border p-4 text-left transition', lang === k ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-500/20' : 'border-line hover:bg-surface')}>
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold', lang === k ? 'bg-teal-500 text-white' : 'bg-surface text-muted')}>{code}</span>
                <span><span className="block text-sm font-semibold">{l}</span><span className="block text-xs text-muted">{d}</span></span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
