'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { helpArticles } from '@/lib/help-content';
import { cn } from '@/lib/utils';
import { Empty } from '@/components/ui/misc';
import { tr } from '@/lib/i18n';

export default function HelpArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const HELP = helpArticles();
  const a = HELP.find((x) => x.slug === slug);
  if (!a) return <Empty icon={<ChevronLeft />} title={tr('Guide not found')} />;
  const i = HELP.indexOf(a);
  return (
    <div className="grid gap-10 lg:grid-cols-[200px_minmax(0,1fr)]">
      <title>{`${a.title} · Help · CreaNova Hub`}</title>
      <nav className="hidden lg:block" aria-label={tr('Guides')}>
        <Link href="/help" className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink"><ChevronLeft className="h-4 w-4" />{tr('All guides')}</Link>
        <ul className="space-y-px">
          {HELP.map((h) => (
            <li key={h.slug}><Link href={`/help/${h.slug}`} aria-current={h.slug === slug ? 'page' : undefined} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px]', h.slug === slug ? 'bg-teal-500/10 font-medium text-teal-700 dark:text-teal-300' : 'text-ink-2 hover:bg-hover')}><h.icon className="h-4 w-4 opacity-70" />{h.title}</Link></li>
          ))}
        </ul>
      </nav>
      <article className="max-w-2xl">
        <Link href="/help" className="mb-4 inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink lg:hidden"><ChevronLeft className="h-4 w-4" />{tr('All guides')}</Link>
        <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 ring-1 ring-teal-500/20"><a.icon className="h-5 w-5" /></span>
        <h1 className="headline text-[26px]">{a.title}</h1>
        <p className="mt-1 text-[15px] text-muted">{a.summary}</p>
        <div className="mt-8 space-y-8">
          {a.sections.map((s) => (
            <section key={s.h}>
              <h2 className="mb-2 text-[16px] font-semibold">{s.h}</h2>
              <div className="text-[14px] leading-relaxed text-ink-2 [&_code]:rounded [&_code]:bg-surface [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[12.5px]">{s.body}</div>
            </section>
          ))}
        </div>
        <div className="mt-12 flex justify-between border-t border-line pt-4 text-[13px]">
          {i > 0 ? <Link href={`/help/${HELP[i - 1].slug}`} className="text-muted hover:text-ink">← {HELP[i - 1].title}</Link> : <span />}
          {i < HELP.length - 1 && <Link href={`/help/${HELP[i + 1].slug}`} className="font-medium text-teal-600 hover:underline">{HELP[i + 1].title} →</Link>}
        </div>
      </article>
    </div>
  );
}
