'use client';
import Link from 'next/link';
import type { Activity } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { Avatar } from './ui/misc';

const verbs: Record<string, (m: Record<string, unknown>) => string> = {
  'auth.login': () => 'signed in',
  'auth.password_changed': () => 'changed their password',
  'auth.reset_requested': () => 'asked for a password reset e-mail',
  'auth.password_reset_done': () => 'reset their password from the e-mail link',
  'submission.created': (m) => `delivered “${m.title}” to ${m.project}${m.files ? ` (${m.files} files)` : ''}`,
  'submission.reviewed': (m) => `reviewed a delivery: ${String(m.status).toLowerCase().replace('_', ' ')}`,
  'submission.deleted': (m) => `deleted the delivery “${m.title}”`,
  'asset.uploaded': (m) => `uploaded ${m.count} file${Number(m.count) > 1 ? 's' : ''}`,
  'asset.deleted': (m) => `deleted the file “${m.name}”`,
  'folder.created': (m) => `created the folder “${m.name}”`,
  'folder.deleted': (m) => `deleted the folder “${m.name}”`,
  'project.created': (m) => `created the project “${m.name}”`,
  'project.updated': (m) => `updated the project “${m.name}”`,
  'comment.created': () => 'commented on a delivery',
  'user.created': (m) => `created the account @${m.username}`,
  'user.updated': () => 'updated a member',
  'user.password_reset': () => 'reset a member’s password',
};

export function ActivityList({ items }: { items: Activity[] }) {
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
