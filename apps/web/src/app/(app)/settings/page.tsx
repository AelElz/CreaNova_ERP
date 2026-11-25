'use client';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, KeyRound, Settings, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { api, upload } from '@/lib/api';
import { useMe } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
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

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      qc.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader icon={<Settings />} title="Settings" subtitle="Your profile and password." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <SectionTitle icon={<UserRound />}>Profile</SectionTitle>
          <div className="mb-6 flex items-center gap-4">
            <Avatar user={me} size={72} />
            <Button variant="outline" size="sm" loading={busy === 'avatar'} onClick={() => file.current?.click()}><Camera className="h-4 w-4" /> Change photo</Button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const form = new FormData();
              form.append('file', f);
              run('avatar', () => upload('/users/me/avatar', form), 'Photo updated');
            }} />
          </div>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run('profile', () => api('/users/me', { method: 'PATCH', json: { name, jobTitle, bio } }), 'Profile saved'); }}>
            <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
            <Field label="Job title"><Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Video editor, videographer…" /></Field>
            <Field label="Bio" hint="Shown on your portfolio."><Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} /></Field>
            <Button type="submit" loading={busy === 'profile'}>Save profile</Button>
          </form>
        </Card>
        <Card className="self-start p-6">
          <SectionTitle icon={<KeyRound />}>Password</SectionTitle>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run('pw', () => api('/auth/change-password', { method: 'POST', json: { current, next } }), 'Password changed').then(() => { setCurrent(''); setNext(''); }); }}>
            <Field label="Current password"><Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" /></Field>
            <Field label="New password" hint="At least 8 characters."><Input type="password" value={next} onChange={(e) => setNext(e.target.value)} minLength={8} required autoComplete="new-password" /></Field>
            <Button type="submit" loading={busy === 'pw'}>Change password</Button>
          </form>
          <p className="mt-5 rounded-2xl bg-surface p-4 text-[13px] text-muted">Passwords are stored as an argon2id hash. Even admins can’t see them — they can only set a new one for you.</p>
        </Card>
      </div>
    </>
  );
}
