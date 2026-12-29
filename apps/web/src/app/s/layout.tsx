import type { Metadata } from 'next';

// The address is the key: keep it out of search engines and out of the "came from" header.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function SharedLayout({ children }: { children: React.ReactNode }) {
  return children;
}
