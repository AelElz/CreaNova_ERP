import { AppShell } from '@/components/app-shell';

// Every page inside sets its own title; a default one could arrive later and take its place.
export const metadata = { title: null };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
