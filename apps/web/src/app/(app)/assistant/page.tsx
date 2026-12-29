'use client';

import { Fragment, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUp, ArrowUpLeft, Newspaper, Sparkles } from 'lucide-react';
import { FeedList } from '@/components/feed-list';
import { Avatar } from '@/components/ui/misc';
import { useMe } from '@/lib/session';
import { sampleReply, useAssistant } from '@/components/assistant-conversation';
import { useT } from '@/lib/i18n';

export default function AssistantPage() {
  const router = useRouter();
  const me = useMe();
  const t = useT();
  const { draft, setDraft, prompts, clear, send: sendPrompt } = useAssistant();
  const input = useRef<HTMLTextAreaElement>(null);
  const timeline = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const checkWidth = () => { if (!desktop.matches) router.replace('/'); };
    checkWidth();
    desktop.addEventListener('change', checkWidth);
    return () => desktop.removeEventListener('change', checkWidth);
  }, [router]);

  useEffect(() => {
    const el = timeline.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [prompts]);

  function send() {
    sendPrompt();
    input.current?.focus();
  }

  return (
    <div className="hidden h-full min-h-0 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(360px,1fr)]"><title>{`${t('Studio assistant')} · CreaNova Hub`}</title>
      <section className="min-w-0 overflow-y-auto p-6 xl:p-9" aria-label={t('Feed')}>
        <Link href="/" className="inline-flex items-center gap-1.5 rounded text-sm text-muted hover:text-ink"><ArrowUpLeft size={16} />{t('Back to feed')}</Link>
        <h2 className="my-6 flex items-center gap-2 text-xl font-semibold"><Newspaper size={20} className="text-teal-600" />{t('Feed')}</h2>
        <FeedList params={{}} />
      </section>
      <section aria-labelledby="assistant-heading" className="my-2 mr-2 flex min-h-0 min-w-0 flex-col rounded-2xl border border-line bg-frame">
        <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
          <h1 id="assistant-heading" className="flex items-center gap-2 font-semibold"><Sparkles size={18} className="text-teal-600" />{t('Studio assistant')}</h1>
          <button type="button" disabled={!prompts.length} onClick={() => { clear(); input.current?.focus(); }} className="rounded-full bg-surface px-3 py-1.5 text-sm text-ink-2 hover:bg-hover disabled:opacity-50">{t('Clear chat')}</button>
        </header>
        <div ref={timeline} className="min-h-0 flex-1 overflow-y-auto px-5 py-7 xl:px-8">
          <div role="log" aria-label={t('Conversation')} className="flex min-h-full flex-col justify-end gap-6">
            {!prompts.length && <div><Sparkles className="mb-3 text-teal-600" size={25} /><h2 className="text-xl font-semibold">{t('Start a conversation')}</h2><p className="mt-1 text-sm text-muted">{t('Try the chat with a sample reply.')}</p></div>}
            {prompts.map((prompt, i) => (
              <Fragment key={i}>
                <div className="flex items-start gap-3"><Avatar user={me} size={28} /><div className="min-w-0"><p className="text-sm font-semibold">{t('You')}</p><p className="mt-1 whitespace-pre-wrap break-words">{prompt}</p></div></div>
                <div className="flex items-start gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700"><Sparkles size={15} /></span><div><p className="text-sm font-semibold">{t('Studio assistant')}</p><p className="mt-1 leading-relaxed">{t(sampleReply)}</p></div></div>
              </Fragment>
            ))}
          </div>
        </div>
        <form onSubmit={event => { event.preventDefault(); send(); }} className="m-5 mt-0 flex items-end gap-2 rounded-3xl border border-line bg-card py-2 pl-4 pr-2 focus-within:border-teal-500 xl:mx-8">
          <textarea ref={input} rows={2} value={draft} onChange={event => setDraft(event.target.value)} aria-label={t('Message the assistant')} placeholder={t('Message the assistant')} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
          }} className="flex-1 resize-none bg-transparent py-1 text-sm outline-none" />
          <button type="submit" aria-label={t('Send')} disabled={!draft.trim()} className="grid size-9 place-items-center rounded-full bg-teal-600 text-card disabled:bg-surface disabled:text-muted"><ArrowUp size={18} /></button>
        </form>
      </section>
    </div>
  );
}
