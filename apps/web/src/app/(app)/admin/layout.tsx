'use client';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AdminOnly } from '@/components/admin-guard';
import { Segmented } from '@/components/ui/segmented';
import { api } from '@/lib/api';
import { tr } from '@/lib/i18n';

/** Everything for running the studio, in one place with four tabs. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminOnly><Tabs>{children}</Tabs></AdminOnly>;
}

function Tabs({ children }: { children: ReactNode }) {
  const path = usePathname();
  const waiting = useQuery({ queryKey: ['access', 'count'], queryFn: () => api<{ count: number }>('/access/pending-count'), refetchInterval: 30_000 });
  const value = ['/admin/members', '/admin/access', '/admin/activity'].find((p) => path.startsWith(p)) ?? '/admin';
  return (
    <>
      <h1 className="headline mb-4 text-[28px]">{tr('Manage studio')}</h1>
      <Segmented label={tr('Manage studio')} value={value} className="mb-6" items={[
        { value: '/admin', label: tr('Overview'), href: '/admin' },
        { value: '/admin/members', label: tr('People'), href: '/admin/members' },
        { value: '/admin/access', label: tr('Sign-ups and roles'), href: '/admin/access', count: waiting.data?.count, news: true },
        { value: '/admin/activity', label: tr('Activity'), href: '/admin/activity' },
      ]} />
      {children}
    </>
  );
}
