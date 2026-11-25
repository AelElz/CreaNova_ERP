'use client';
import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useMe } from '@/lib/session';
import { Empty } from './ui/misc';

export function AdminOnly({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.role !== 'ADMIN') return <Empty icon={<ShieldAlert />} title="Admins only" text="This area is reserved for studio managers." />;
  return <>{children}</>;
}
