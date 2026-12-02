import type { ReactNode } from 'react';
import type { BookOpen } from 'lucide-react';

export type HelpArticle = { slug: string; title: string; summary: string; icon: typeof BookOpen; sections: { h: string; body: ReactNode }[] };

export const K = ({ children }: { children: ReactNode }) => <kbd className="kbd">{children}</kbd>;
