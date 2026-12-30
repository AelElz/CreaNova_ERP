'use client';
import Link from 'next/link';
import type { Activity } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { Avatar } from './ui/misc';
import { plural, tr } from '@/lib/i18n';

const verbs: Record<string, (m: Record<string, unknown>) => string> = {
  'auth.login': () => tr('signed in'),
  'auth.google_linked': () => tr('linked their Google account'),
  'auth.password_changed': () => tr('changed their password'),
  'auth.reset_requested': () => tr('asked for a password reset e-mail'),
  'auth.password_reset_done': () => tr('reset their password from the e-mail link'),
  'submission.created': (m) => `${tr('delivered “{title}” to {project}', { title: String(m.title), project: String(m.project) })}${m.files ? ` (${plural(Number(m.files), '{n} file', '{n} files')})` : ''}`,
  'submission.reviewed': (m) => tr('reviewed a delivery: {status}', { status: tr(({ PENDING: 'Waiting for review', APPROVED: 'Approved', CHANGES_REQUESTED: 'Changes requested' } as Record<string, string>)[String(m.status)] ?? String(m.status)).toLowerCase() }),
  'submission.deleted': (m) => tr('deleted the delivery “{title}”', { title: String(m.title) }),
  'asset.uploaded': (m) => plural(Number(m.count), 'uploaded {n} file', 'uploaded {n} files'),
  'asset.deleted': (m) => tr('deleted the file “{name}”', { name: String(m.name) }),
  'folder.created': (m) => tr('created the folder “{name}”', { name: String(m.name) }),
  'folder.deleted': (m) => tr('deleted the folder “{name}”', { name: String(m.name) }),
  'share.created': (m) => tr('shared “{name}”', { name: String(m.name) }),
  'share.removed': (m) => tr('removed someone’s access to “{name}”', { name: String(m.name) }),
  'task.created': (m) => tr('created task {id} · {title}', { id: String(m.id), title: String(m.title) }),
  'task.status': (m) => tr('moved {id} to {status}', { id: String(m.id), status: tr(({ BACKLOG: 'Backlog', TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Done', CANCELED: 'Canceled' } as Record<string, string>)[String(m.status)] ?? String(m.status)) }),
  'project.created': (m) => tr('created the project “{name}”', { name: String(m.name) }),
  'project.updated': (m) => tr('updated the project “{name}”', { name: String(m.name) }),
  'comment.created': () => tr('commented on a delivery'),
  'user.created': (m) => tr('created the account @{username}', { username: String(m.username) }),
  'user.updated': () => tr('updated a member'),
  'user.password_reset': () => tr('reset a member’s password'),
  'access.approved': () => tr('approved a sign-up'),
  'access.rejected': () => tr('refused a sign-up'),
  'access.roles_updated': () => tr('changed a member’s roles'),
};

export function ActivityList({ items }: { items: Activity[] }) {
  if (!items.length) return <p className="py-6 text-sm text-muted">{tr('No activity to show.')}</p>;
  return (
    <ul className="divide-y divide-line/60">
      {items.map((a) => (
        <li key={a.id} className="flex items-center gap-3 py-3">
          <Avatar user={a.user} size={32} />
          <p className="min-w-0 flex-1 text-sm">
            <Link href={`/u/${a.user.username}`} className="font-semibold hover:underline">{a.user.name}</Link>{' '}
            <span className="text-ink-2">{(verbs[a.action] ?? (() => a.action))(a.meta ?? {})}</span>
          </p>
          <span className="shrink-0 text-xs text-muted">{timeAgo(a.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}
