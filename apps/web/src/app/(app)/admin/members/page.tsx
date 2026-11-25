'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { HardDrive, KeyRound, MoreHorizontal, Pencil, Search, UserPlus, UserRound, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Brand, Role, User } from '@/lib/types';
import { brandLabel, timeAgo } from '@/lib/format';
import { AdminOnly } from '@/components/admin-guard';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Avatar, Badge, PageHeader, Skeleton } from '@/components/ui/misc';

export default function MembersPage() {
  return <AdminOnly><Members /></AdminOnly>;
}

function Members() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const users = useQuery({ queryKey: ['users', 'admin'], queryFn: () => api<User[]>('/users?all=1') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });

  const columns = useMemo<ColumnDef<User, any>[]>(() => [
    { accessorKey: 'name', header: 'Member', cell: ({ row }) => (
      <span className="flex items-center gap-2.5"><Avatar user={row.original} size={32} /><span><span className="block font-semibold">{row.original.name}</span><span className="block text-xs text-muted">{row.original.email}</span></span></span>
    ) },
    { accessorKey: 'username', header: 'Username', cell: ({ getValue }) => <span className="text-muted">@{getValue()}</span> },
    { accessorKey: 'jobTitle', header: 'Role in studio', cell: ({ getValue }) => getValue() ?? <span className="text-faint">—</span> },
    { accessorKey: 'brand', header: 'Studio', cell: ({ getValue }) => <Badge tone="teal">{brandLabel(getValue())}</Badge> },
    { accessorKey: 'role', header: 'Access', cell: ({ getValue }) => getValue() === 'ADMIN' ? <Badge tone="orange">Admin</Badge> : <Badge>Member</Badge> },
    { accessorKey: 'isActive', header: 'Status', cell: ({ row }) => <span className="flex gap-1">{row.original.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>}{row.original.mustChangePassword && <Badge tone="teal">Temp. password</Badge>}</span> },
    { id: 'deliveries', accessorFn: (u) => u._count?.submissions ?? 0, header: 'Deliveries', cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { accessorKey: 'lastLoginAt', header: 'Last sign-in', cell: ({ getValue }) => <span className="text-muted">{getValue() ? timeAgo(getValue()) : 'Never'}</span> },
    { id: 'actions', header: '', enableSorting: false, cell: ({ row }) => (
      <Menu trigger={<button className="rounded-full p-1.5 text-muted hover:bg-surface" aria-label="Actions"><MoreHorizontal className="h-4 w-4" /></button>}>
        <MenuItem icon={<UserRound />} onSelect={() => (window.location.href = `/u/${row.original.username}`)}>View portfolio</MenuItem>
        <MenuItem icon={<HardDrive />} onSelect={() => (window.location.href = `/library?owner=${row.original.id}`)}>Open files</MenuItem>
        <MenuItem icon={<Pencil />} onSelect={() => setEditing(row.original)}>Edit</MenuItem>
        <MenuItem icon={<KeyRound />} onSelect={() => setResetting(row.original)}>Set new password</MenuItem>
      </Menu>
    ) },
  ], []);

  return (
    <>
      <PageHeader icon={<Users />} eyebrow="accounts & access" title="Members" subtitle="Create accounts, manage access. Passwords are encrypted (argon2) — nobody can read them."
        actions={<Button onClick={() => setCreating(true)}><UserPlus className="h-4 w-4" /> Add member</Button>} />
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search members" className="pl-10" />
      </div>
      {users.isLoading ? <Skeleton className="h-64 rounded-3xl" /> : (
        <DataTable data={users.data ?? []} columns={columns} filter={filter}
          mobileCard={(u) => (
            <div className="flex items-center gap-3">
              <Avatar user={u} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{u.name}</p>
                <p className="truncate text-xs text-muted">{u.email}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {u.role === 'ADMIN' ? <Badge tone="orange">Admin</Badge> : <Badge>Member</Badge>}
                  {u.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>}
                  {u.mustChangePassword && <Badge tone="teal">Temp. password</Badge>}
                </div>
              </div>
              <Menu trigger={<button className="rounded-full p-2 text-muted hover:bg-surface" aria-label="Actions"><MoreHorizontal className="h-5 w-5" /></button>}>
                <MenuItem icon={<UserRound />} onSelect={() => (window.location.href = `/u/${u.username}`)}>View portfolio</MenuItem>
                <MenuItem icon={<HardDrive />} onSelect={() => (window.location.href = `/library?owner=${u.id}`)}>Open files</MenuItem>
                <MenuItem icon={<Pencil />} onSelect={() => setEditing(u)}>Edit</MenuItem>
                <MenuItem icon={<KeyRound />} onSelect={() => setResetting(u)}>Set new password</MenuItem>
              </Menu>
            </div>
          )} />
      )}
      <MemberDialog open={creating} onOpenChange={setCreating} onDone={refresh} />
      <MemberDialog open={!!editing} user={editing ?? undefined} onOpenChange={(v) => !v && setEditing(null)} onDone={refresh} />
      <ResetDialog user={resetting} onClose={() => setResetting(null)} />
      <p className="mt-6 text-sm text-muted">Tip: open <Link className="font-medium text-teal-600 hover:underline" href="/admin">the dashboard</Link> to see today’s output per member.</p>
    </>
  );
}

function MemberDialog({ open, onOpenChange, user, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; user?: User; onDone: () => void }) {
  const editing = !!user;
  const [form, setForm] = useState<Record<string, string | boolean>>({});
  const v = (k: string, d: string | boolean = '') => (form[k] ?? (user as unknown as Record<string, string | boolean>)?.[k] ?? d);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: () => editing
      ? api(`/users/${user!.id}`, { method: 'PATCH', json: { name: v('name'), email: v('email'), jobTitle: v('jobTitle') || undefined, role: v('role'), brand: v('brand'), isActive: v('isActive', true) === true || v('isActive') === 'true' } })
      : api('/users', { method: 'POST', json: { name: v('name'), email: v('email'), username: v('username'), password: v('password'), jobTitle: v('jobTitle') || undefined, role: v('role', 'MEMBER'), brand: v('brand', 'CREANOVA') } }),
    onSuccess: () => { toast.success(editing ? 'Member updated' : 'Account created — share the temporary password privately. They’ll pick their own at first sign-in.'); setForm({}); onDone(); onOpenChange(false); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setForm({}); onOpenChange(o); }} title={editing ? `Edit ${user!.name}` : 'Add member'} icon={editing ? <Pencil className="h-[18px] w-[18px]" /> : <UserPlus className="h-[18px] w-[18px]" />}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4" key={user?.id ?? 'new'}>
        <Field label="Full name"><Input value={v('name') as string} onChange={set('name')} required minLength={2} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail"><Input type="email" value={v('email') as string} onChange={set('email')} required /></Field>
          {!editing && <Field label="Username" hint="Used in the profile link"><Input value={v('username') as string} onChange={set('username')} pattern="[a-z0-9._\-]{3,30}" required placeholder="e.g. yassine" /></Field>}
          <Field label="Job title"><Input value={v('jobTitle') as string} onChange={set('jobTitle')} placeholder="Video editor" /></Field>
          <Field label="Studio">
            <Select value={v('brand', 'CREANOVA') as Brand} onChange={set('brand')}><option value="CREANOVA">CreaNova</option><option value="ROLL_STUDIO">Roll Studio</option></Select>
          </Field>
          <Field label="Access">
            <Select value={v('role', 'MEMBER') as Role} onChange={set('role')}><option value="MEMBER">Member</option><option value="ADMIN">Admin</option></Select>
          </Field>
          {editing && (
            <Field label="Status">
              <Select value={String(v('isActive', true))} onChange={set('isActive')}><option value="true">Active</option><option value="false">Disabled (cannot sign in)</option></Select>
            </Field>
          )}
        </div>
        {!editing && <Field label="Initial password" hint="At least 8 characters. They can change it in Settings."><Input type="text" value={v('password') as string} onChange={set('password')} minLength={8} required autoComplete="new-password" /></Field>}
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={save.isPending}>{editing ? 'Save' : 'Create account'}</Button></div>
      </form>
    </Dialog>
  );
}

function ResetDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const save = useMutation({
    mutationFn: () => api(`/users/${user!.id}/reset-password`, { method: 'POST', json: { password } }),
    onSuccess: () => { toast.success('Temporary password set — they’ll be asked to choose a new one at sign-in'); setPassword(''); onClose(); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <Dialog open={!!user} onOpenChange={(v) => !v && onClose()} title="Set a new password" description={user ? `For ${user.name}. The old password can’t be viewed — it’s encrypted.` : undefined} icon={<KeyRound className="h-[18px] w-[18px]" />}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
        <Input type="text" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required placeholder="New password (8+ characters)" autoComplete="new-password" />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>Set password</Button></div>
      </form>
    </Dialog>
  );
}
