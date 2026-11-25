'use client';
import { createContext, useContext } from 'react';
import type { User } from './types';

export const SessionContext = createContext<User | null>(null);

export function useMe(): User {
  const me = useContext(SessionContext);
  if (!me) throw new Error('useMe() used outside the signed-in area');
  return me;
}
