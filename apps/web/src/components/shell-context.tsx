'use client';
import { createContext, useContext } from 'react';
import type { TaskStatus } from '@/lib/types';

/** Global "create" actions available anywhere in the app (task, message). */
export const ShellContext = createContext<{ openSearch: () => void; createTask: (projectId?: string, status?: TaskStatus) => void; newMessage: (mode?: 'dm' | 'channel') => void }>({
  openSearch: () => undefined,
  createTask: () => undefined,
  newMessage: () => undefined,
});
export const useShell = () => useContext(ShellContext);
