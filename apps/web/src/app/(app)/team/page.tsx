'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { brandLabel } from '@/lib/format';
import { Avatar, Badge, Card, GridSkeleton, PageHeader, ErrorState } from '@/components/ui/misc';
import { plural, tr } from '@/lib/i18n';

export default function TeamPage() {
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users') });
  return (
    <>
      <PageHeader icon={<Users />} eyebrow={tr('(05) the studio')} title={tr('Team')} subtitle={tr('Everyone at CreaNova & Roll Studio — open a profile to see their portfolio.')} />
      {users.isLoading ? <GridSkeleton count={6} aspect="h-20" /> : users.isError && !users.data ? <ErrorState what="the team" error={users.error} retry={() => users.refetch()} /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {users.data?.map((u) => (
            <Link key={u.id} href={`/u/${u.username}`}>
              <Card className="flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-float">
                <Avatar user={u} size={56} />
                <div className="min-w-0">
                  <p className="headline truncate text-[17px]">{u.name}</p>
                  <p className="truncate text-sm text-muted">{u.jobTitle ?? '—'}</p>
                  <div className="mt-1.5 flex gap-1.5">
                    <Badge tone="teal">{brandLabel(u.brand)}</Badge>
                    {u.role === 'ADMIN' && <Badge tone="orange">{tr('Admin')}</Badge>}
                    <Badge>{plural(u._count?.submissions ?? 0, '{n} delivery', '{n} deliveries')}</Badge>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
