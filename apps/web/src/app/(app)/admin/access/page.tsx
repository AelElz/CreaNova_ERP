'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Disclosure } from '@/components/ui/disclosure';
import { tr } from '@/lib/i18n';
import { formatPhone } from '@/lib/phone';
import { AdminOnly } from '@/components/admin-guard';
import { Button } from '@/components/ui/button';

import { SignupApprovals } from '@/components/signup-approvals';

type Choice = { key: string; label: string };
type Access = {
  roles: Choice[];
  requests: { subject: string; name: string; email: string }[];
  members: { id: string; name: string; email: string; phone: string | null; role: string; studioRoles: { key: string }[] }[];
};

export default function AccessPage() {
  return <AdminOnly><AccessPanel /></AdminOnly>;
}
function AccessPanel() {
  const query = useQuery({ queryKey: ['access'], queryFn: () => api<Access>('/access'), refetchInterval: 30000 });
  const [openId, setOpenId] = useState('');
  const data = query.data;
  if (!data) return <p>{query.isError ? <button onClick={() => query.refetch()}>{tr('Could not load approvals. Try again')}</button> : tr('Loading…')}</p>;
  return <div className="space-y-5">
    <title>{`${tr('Sign-ups and roles')} · CreaNova Hub`}</title>
    <SignupApprovals expanded />
    <h2 className="headline text-lg">{tr('Member roles')}</h2>
    <div className="overflow-hidden rounded-xl border border-line bg-card">{data.members.map(m => {
      const roles = [...m.studioRoles.map(r => r.key), ...(m.role === 'ADMIN' ? ['admin'] : [])].sort();
      return <RoleEditor key={m.id+roles.join(',')} title={m.name} email={m.phone ? `${m.email} · ${formatPhone(m.phone)}` : m.email} path={'/access/members/'+m.id} options={data.roles} current={roles} open={openId === m.id} onToggle={() => setOpenId(openId === m.id ? '' : m.id)} />;
    })}</div>
  </div>;
}
function RoleEditor({title,email,path,options,current,open,onToggle}: {title:string; email:string; path:string; options:Choice[]; current:string[]; open:boolean; onToggle:()=>void}) {
  const [selected, setSelected] = useState(current);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  async function submit() {
    setBusy(true);
    try {
      await api(path+'/roles', {method: 'PUT', json: {roles:selected}});
      await Promise.all(['access','users','me'].map(k => qc.invalidateQueries({queryKey:[k]})));
      toast.success(tr('Roles saved for {name}', { name: title }));
      onToggle();
    } catch (err) { toast.error(friendlyError(err)); }
    finally {setBusy(false);}
  }
  const names = options.filter(o => current.includes(o.key)).map(o => tr(o.label)).join(', ');
  const changed = [...selected].sort().join() !== [...current].sort().join();
  return <div className="border-b border-line/60 last:border-b-0">
    <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-hover/60">
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span><span className="block truncate text-xs text-muted">{email}</span></span>
      <span className={cn('truncate text-sm max-sm:max-w-32', names ? 'text-ink-2' : 'text-faint')}>{names || tr('No role yet')}</span>
      <ChevronDown className={cn('h-4 w-4 shrink-0 text-faint transition-transform duration-200', open && 'rotate-180')} />
    </button>
    <Disclosure open={open}>
      <fieldset disabled={busy} className="space-y-3 px-4 pb-4 pt-1">
        <legend className="sr-only">{tr('Roles for {name}', { name: title })}</legend>
        <div className="flex flex-wrap gap-2">{options.map(o => { const on = selected.includes(o.key); return <label key={o.key} className={cn('cursor-pointer select-none rounded-full border px-3 py-1.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal-600 max-md:py-2.5', on ? 'border-teal-600 bg-teal-600 text-white' : 'border-line hover:bg-hover')}><input type="checkbox" className="sr-only" checked={on} onChange={e=>setSelected(e.target.checked?[...selected,o.key]:selected.filter(k=>k!==o.key))}/>{tr(o.label)}</label>; })}</div>
        {selected.includes('admin') && <p className="text-sm text-muted">{tr('Admin can approve signups and manage studio access.')}</p>}
        <Button disabled={!selected.length || !changed || busy} onClick={()=>submit()}>{tr('Save roles')}</Button>
      </fieldset>
    </Disclosure>
  </div>;
}
