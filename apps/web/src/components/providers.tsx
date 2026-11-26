'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useEffect, useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme } from '@/lib/theme';
import { ConfirmProvider } from './confirm';

function ThemedToaster() {
  const { pref } = useTheme();
  return <Toaster position="top-center" theme={pref} toastOptions={{ className: '!rounded-2xl !font-sans' }} />;
}

export function Providers({ children }: { children: ReactNode }) {
  // iOS Safari only applies :active (instant press feedback) when a touch listener exists
  useEffect(() => {
    const noop = () => undefined;
    document.addEventListener('touchstart', noop, { passive: true });
    return () => document.removeEventListener('touchstart', noop);
  }, []);
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } } }),
  );
  return (
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <ConfirmProvider>{children}</ConfirmProvider>
        <ThemedToaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
