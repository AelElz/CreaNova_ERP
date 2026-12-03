import { Fragment, type ReactNode } from 'react';

/**
 * Tiny, safe message formatter (no HTML injection): links, @mentions, **bold**, `code`, line breaks.
 */
const TOKEN = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]])|(@[a-z0-9._-]{3,30})|(\*\*[^*\n]+\*\*)|(`[^`\n]+`)/gi;

export function RichText({ text, meUsername }: { text: string; meUsername?: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, li) => {
        const out: ReactNode[] = [];
        let last = 0;
        for (const m of line.matchAll(TOKEN)) {
          const i = m.index ?? 0;
          if (i > last) out.push(line.slice(last, i));
          const [tok] = m;
          if (m[1]) out.push(<a key={i} href={tok} target="_blank" rel="noreferrer" className="text-teal-600 underline decoration-teal-500/40 underline-offset-2 hover:decoration-teal-500">{tok}</a>);
          else if (m[2]) {
            const mine = meUsername && tok.slice(1).toLowerCase() === meUsername.toLowerCase();
            out.push(<span key={i} className={mine ? 'rounded bg-orange-500/15 px-0.5 font-medium text-orange-600 dark:text-orange-300' : 'rounded bg-teal-500/10 px-0.5 font-medium text-teal-700 dark:text-teal-300'}>{tok}</span>);
          } else if (m[3]) out.push(<strong key={i} className="font-semibold">{tok.slice(2, -2)}</strong>);
          else if (m[4]) out.push(<code key={i} className="rounded bg-surface px-1 py-0.5 font-mono text-[.875rem]">{tok.slice(1, -1)}</code>);
          last = i + tok.length;
        }
        if (last < line.length) out.push(line.slice(last));
        return <Fragment key={li}>{out}{li < lines.length - 1 && <br />}</Fragment>;
      })}
    </>
  );
}
