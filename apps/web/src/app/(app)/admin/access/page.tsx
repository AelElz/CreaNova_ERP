'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { AdminOnly } from '@/components/admin-guard';
import { Button } from '@/components/ui/button';

type Choice = { key: string; label: string };
type Access = {
  roles: Choice[];
  requests: { subject: string; name: string; email: string }[];
  members: { id: string; name: string; email: string; role: string; studioRoles: { key: string }[] }[];
};

export default function AccessPage() {
  return <AdminOnly><AccessPanel /></AdminOnly>;
}
function AccessPanel() {
  const query = useQuery({ queryKey: ['access'], queryFn: () => api<Access>('/access'), refetchInterval: 30000 });
  const data = query.data;
  if (!data) return <p>{query.isError ? <button onClick={() => query.refetch()}>Couldn’t load access requests. Try again</button> : 'Loading access requests…'}</p>;
  return <div className="space-y-5">
    <Link href="/admin/members" className="text-teal-700">← Team members</Link>
    <h1 className="headline text-3xl">Studio access</h1>
    <h2 className="headline text-lg">Awaiting approval · {data.requests.length}</h2>
    {!data.requests.length && <p className="text-muted">No pending requests.</p>}
    {data.requests.map(r => <RoleEditor key={r.subject} title={r.name} email={r.email} path={'/access/requests/'+encodeURIComponent(r.subject)} pending options={data.roles} current={[]} />)}
    <h2 className="headline text-lg">Member roles</h2>
    {data.members.map(m => {
      const roles = [...m.studioRoles.map(r => r.key), ...(m.role === 'ADMIN' ? ['admin'] : [])].sort();
      return <RoleEditor key={m.id+roles.join(',')} title={m.name} email={m.email} path={'/access/members/'+m.id} options={data.roles} current={roles} />;
    })}
  </div>;
}
function RoleEditor({title,email,path,pending,options,current}: {title:string; email:string; path:string; pending?:boolean; options:Choice[]; current:string[]}) {
  const [selected, setSelected] = useState(current);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const qc = useQueryClient();
  async function submit(reject = false) {
    setBusy(true);
    try {
      const suffix = pending ? reject ? '/reject' : '/approve' : '/roles';
      await api(path+suffix, {method: pending ? 'POST' : 'PUT', json: reject ? {} : {roles:selected}});
      await Promise.all(['access','users','me'].map(k => qc.invalidateQueries({queryKey:[k]})));
      setMessage('Saved');
    } catch (err) {setMessage(err instanceof Error ? err.message : 'Save failed');}
    finally {setBusy(false);}
  }
  return <fieldset disabled={busy} className="space-y-3 rounded-xl border border-line p-4">
    <legend className="px-1 font-semibold">{title}</legend><p className="text-sm text-muted">{email}</p>
    <div className="flex flex-wrap gap-3">{options.map(o => <label key={o.key} className="flex items-center gap-1.5"><input type="checkbox" checked={selected.includes(o.key)} onChange={e=>setSelected(e.target.checked?[...selected,o.key]:selected.filter(k=>k!==o.key))}/>{o.label}</label>)}</div>
    {selected.includes('admin') && <p className="text-sm text-muted">Admin grants full studio administration, including access approvals.</p>}
    <div className="flex items-center gap-2"><Button disabled={!selected.length || busy} onClick={()=>submit()}>{pending?'Approve access':'Save roles'}</Button>
    {pending && <Button variant="ghost" onClick={()=>submit(true)}>Reject</Button>}<span role="status">{message}</span></div>
  </fieldset>;
}
