'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Search } from 'lucide-react';
import { helpArticles } from '@/lib/help-content';
import { PageHeader } from '@/components/ui/misc';
import { tr } from '@/lib/i18n';

export default function HelpHome() {
  const [q, setQ] = useState('');
  const HELP = helpArticles();
  const items = HELP.filter((a) => (a.title + a.summary).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader icon={<BookOpen />} eyebrow={tr('documentation')} title={tr('Help & docs')} subtitle={tr('Guides for everything in CreaNova Hub. Press ? for keyboard shortcuts.')} />
      <div className="relative mb-6 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search the guides')} aria-label={tr('Search the guides')} className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-[14px] outline-none focus:border-teal-500" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((a) => (
          <Link key={a.slug} href={`/help/${a.slug}`} className="group rounded-xl border border-line bg-card p-4 transition hover:border-teal-500/40 hover:bg-hover">
            <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 ring-1 ring-teal-500/20"><a.icon className="h-[18px] w-[18px]" /></span>
            <p className="text-[14px] font-semibold group-hover:text-teal-700 dark:group-hover:text-teal-300">{a.title}</p>
            <p className="mt-0.5 text-[13px] text-muted">{a.summary}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
