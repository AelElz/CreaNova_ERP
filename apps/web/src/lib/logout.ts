'use client';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { forgetThisDevice } from './push';
import { clearRecent } from './recent';
import { clearSaved } from './saved-cache';

/** Signs out and leaves nothing of this person on the device. */
export function useLogout() {
  const router = useRouter();
  const qc = useQueryClient();
  return async () => {
    await forgetThisDevice().catch(() => undefined); // the next person here must not get your notifications
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    clearRecent();
    clearSaved();
    router.replace('/login');
  };
}
