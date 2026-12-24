'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ChevronDown, UserPlus } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { formatPhone } from '@/lib/phone';
import { Button } from './ui/button';

type Request = { subject: string; name: string; email: string; phone: string | null; roleKey: string | null; photoKey: string | null };
type Choice = { key: string; label: string };
type Queue = { requests: Request[]; roles: Choice[] };
type Result = { username?: string; label: string };

export function SignupApprovals({ expanded = false }: { expanded?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(expanded);
  const [result, setResult] = useState<Result>();
  const queue = useQuery({ queryKey: ['access', 'pending'], queryFn: () => api<Queue>('/access/pending'), refetchInterval: 30_000 });
  if (!expanded && !result && !queue.isError && !queue.data?.requests.length) return null;
  return <section className="mb-5 overflow-hidden rounded-xl border border-line bg-card">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover">
      <UserPlus className="h-5 w-5 text-teal-600" />
      <span className="flex-1 font-semibold">{t('Signup approvals')}</span>
      {queue.data && <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-sm font-semibold">{queue.data.requests.length}</span>}
      <ChevronDown aria-hidden className={'h-4 w-4 transition-transform ' + (open ? 'rotate-180' : '')} />
    </button>
    {result && <p role="status" className="px-4 pb-3 text-sm">{result.label} {result.username && <Link className="underline" href={'/u/'+result.username}>{t('View profile')}</Link>}</p>}
    {open && <div className="space-y-4 border-t border-line p-4">
      {queue.isError && <button onClick={() => queue.refetch()} className="underline">{t('Could not load approvals. Try again')}</button>}
      {queue.isLoading && <p>{t('Loading…')}</p>}
      {queue.data?.requests.length === 0 && <p className="text-sm text-muted">{t('No signups awaiting approval.')}</p>}
      {queue.data?.requests.map(request => <RequestForm key={request.subject} request={request} roles={queue.data.roles} onDone={setResult} />)}
    </div>}
  </section>;
}

function RequestForm({ request, roles, onDone }: { request: Request; roles: Choice[]; onDone: (result: Result) => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asked = roles.find(role => role.key === request.roleKey);
  const [selected, setSelected] = useState<string[]>(asked ? [asked.key] : []);
  const endpoint = '/access/requests/' + encodeURIComponent(request.subject);
  async function decide(profile?: FormData) {
    setBusy(true);
    setError('');
    try {
      if (profile) {
        const user = await api<{username: string}>(endpoint + '/approve', { method: 'POST', json: {
          name: String(profile.get('name')).trim(), username: String(profile.get('username')).trim() || undefined,
          jobTitle: String(profile.get('jobTitle')).trim(), roles: selected,
        } });
        onDone({ username: user.username, label: t('Profile created.') });
      } else {
        await api(endpoint + '/reject', { method: 'POST' });
        onDone({ label: t('Request rejected.') });
      }
      await Promise.all(['access','users','team'].map(key => qc.invalidateQueries({ queryKey: [key] })));
    } catch (e) { setError(e instanceof Error ? e.message : t('Save failed')); }
    finally { setBusy(false); }
  }
  function approve(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void decide(new FormData(e.currentTarget));
  }
  const field = 'mt-1 block w-full rounded-lg border border-line bg-card px-3 py-2 text-ink';
  return <form onSubmit={approve} className="border-b border-line pb-4 last:border-0 last:pb-0">
    <fieldset disabled={busy} className="space-y-3">
      <legend className="font-semibold">{request.name}</legend>
      <div className="flex items-center gap-3">
        {request.photoKey && <img src={'/api' + endpoint + '/photo'} alt={t('Photo of {name}', { name: request.name })} className="h-16 w-16 shrink-0 rounded-full object-cover" />}
        <div className="min-w-0 text-sm text-muted">
          <p className="break-all">{request.email}</p>
          {request.phone && <p><a href={'tel:' + request.phone.replace(/[^+\d]/g, '')} className="hover:underline">{formatPhone(request.phone)}</a></p>}
          {asked && <p>{t('Asked for: {role}', { role: t(asked.label) })}</p>}
        </div>
      </div>
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        <label>{t('Display name')}<input name="name" className={field} defaultValue={request.name.slice(0,80)} required minLength={2} maxLength={80}/></label>
        <label>{t('Profile username (optional)')}<input name="username" className={field} pattern="[a-z0-9._\-]{3,30}" title={t('3–30 lowercase letters, digits, dots, underscores or hyphens')} maxLength={30}/></label>
        <label>{t('Job title (optional)')}<input name="jobTitle" className={field} defaultValue={asked?.label} maxLength={80}/></label>
      </div>
      <fieldset><legend className="mb-2 text-sm font-semibold">{t('Assign roles')}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">{roles.map(role => <label key={role.key} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={selected.includes(role.key)} onChange={e => setSelected(e.target.checked ? [...selected, role.key] : selected.filter(k => k !== role.key))}/>{t(role.label)}
        </label>)}</div>
      </fieldset>
      {selected.includes('admin') && <p className="text-sm text-muted">{t('Admin can approve signups and manage studio access.')}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy || !selected.length}>{t('Approve and create profile')}</Button>
        <Button type="button" variant="ghost" onClick={() => decide()}>{t('Reject')}</Button></div>
    </fieldset>
  </form>;
}
