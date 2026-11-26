'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { directBase } from './api';

type Ctx = { socket: Socket | null; online: Set<string>; connected: boolean };
const SocketCtx = createContext<Ctx>({ socket: null, online: new Set(), connected: false });
export const useSocketCtx = () => useContext(SocketCtx);

/** Subscribe to a socket event for the lifetime of a component. */
export function useSocketEvent<T = any>(event: string, handler: (data: T) => void) {
  const { socket } = useSocketCtx();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return;
    const fn = (d: T) => ref.current(d);
    socket.on(event, fn);
    return () => {
      socket.off(event, fn);
    };
  }, [socket, event]);
}

/** One WebSocket per tab (Socket.IO) — chat messages, typing, presence and call signaling. */
export function SocketProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // In production the base is "/api" (nginx) — Socket.IO must then talk to the page's own origin.
    const base = directBase();
    const s = io(base.startsWith('/') ? window.location.origin : base, { path: '/socket.io', withCredentials: true, transports: ['websocket', 'polling'] });
    setSocket(s);
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('presence', ({ userId, online: on }: { userId: string; online: boolean }) =>
      setOnline((prev) => {
        const next = new Set(prev);
        if (on) next.add(userId); else next.delete(userId);
        return next;
      }),
    );
    // keep sidebar unread counters fresh
    const refreshLists = () => {
      qc.invalidateQueries({ queryKey: ['chat', 'channels'] });
      qc.invalidateQueries({ queryKey: ['chat', 'unread'] });
    };
    s.on('message:new', refreshLists);
    s.on('channels:changed', refreshLists);
    s.on('read', refreshLists);
    return () => {
      s.disconnect();
    };
  }, [qc]);

  return <SocketCtx.Provider value={{ socket, online, connected }}>{children}</SocketCtx.Provider>;
}

/** Seed presence from a REST response (online ids) without losing live updates. */
export function useSeedPresence(ids?: string[]) {
  const ctx = useSocketCtx();
  return ids ? new Set([...ids, ...ctx.online]) : ctx.online;
}
