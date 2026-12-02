'use client';
import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useMe } from '@/lib/session';
import { Empty } from './ui/misc';
import { tr } from '@/lib/i18n';

export function AdminOnly({ children }: { children: ReactNode }) {
  const me = useMe();
  if (me.role !== 'ADMIN') return <Empty icon={<ShieldAlert />} title={tr('Admins only')} text={tr('This area is reserved for studio managers.')} />;
  return <>{children}</>;
}
