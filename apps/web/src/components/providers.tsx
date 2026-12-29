'use client';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { friendlyError } from '@/lib/api';
import { useEffect, useState, type ReactNode } from 'react';
import { ThemeProvider, useTheme } from '@/lib/theme';
import { LanguageProvider } from '@/lib/i18n';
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
    () => new QueryClient({
      defaultOptions: { queries: { staleTime: 15_000, gcTime: 60 * 60_000, retry: 1, refetchOnWindowFocus: true } },
      // Safety net: a save that fails must never fail silently. Mutations with their own onError
      // keep their wording; every other one still tells people what happened.
      mutationCache: new MutationCache({
        onError: (error, _vars, _ctx, mutation) => {
          if (!mutation.options.onError) toast.error(friendlyError(error));
        },
      }),
    }),
  );
  return (
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <LanguageProvider><ConfirmProvider>{children}</ConfirmProvider></LanguageProvider>
        <ThemedToaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
