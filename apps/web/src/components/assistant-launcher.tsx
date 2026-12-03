'use client';

import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Globe, Maximize2, Plus, Sparkles, X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { sampleReply, useAssistant } from './assistant-conversation';
import { useShell } from './shell-context';
import { Menu, MenuItem } from './ui/menu';
import styles from './assistant.module.css';

const ideas = ['Draft a project brief', 'Brainstorm ideas for a delivery'];

export function AssistantLauncher() {
  const t = useT();
  const { draft, setDraft, prompts, send } = useAssistant();
  const { openSearch } = useShell();
  const [expanded, setExpanded] = useState(false);
  const [showReply, setShowReply] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const restoreFocus = useRef(false);
  const composerId = useId();

  useLayoutEffect(() => {
    if (expanded) input.current?.focus({ preventScroll: true });
    else if (restoreFocus.current) trigger.current?.focus({ preventScroll: true });
    restoreFocus.current = false;
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;
    function dismissOutside(event: PointerEvent) {
      const target = event.target;
      // Prompt ideas open in a menu portal outside the form.
      if (target instanceof Element && !form.current?.contains(target) && !target.closest('[role="menu"]')) {
        setExpanded(false);
      }
    }
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [expanded]);

  function close() {
    restoreFocus.current = true;
    setExpanded(false);
  }

  function submit() {
    if (!draft.trim()) return;
    send();
    setShowReply(true);
    input.current?.focus();
  }

  return (
    <div className={styles.dock}>
      <form ref={form} data-expanded={expanded} aria-label={t('Studio assistant')} className={styles.composer}
        onSubmit={event => { event.preventDefault(); submit(); }}
        onKeyDown={event => {
          if (expanded && event.key === 'Escape' && !event.defaultPrevented && form.current?.contains(event.target as Node)) {
            event.preventDefault();
            close();
          }
        }}>
        <Sparkles size={19} className={styles.spark} aria-hidden="true" />
        <button ref={trigger} type="button" className={styles.trigger} inert={expanded}
          aria-expanded={expanded} aria-controls={composerId} onClick={() => setExpanded(true)}>
          <span>{draft.trim() || t('Ask the studio assistant…')}</span>
        </button>
        <div id={composerId} className={styles.reveal} inert={!expanded}>
          <div className={styles.clip}>
            <div className={styles.content}>
              {showReply && prompts.length > 0 && (
                <div role="log" aria-label={t('Conversation')} className="mb-3 max-h-[22vh] overflow-y-auto border-b border-line pb-3 text-sm">
                  <p className="whitespace-pre-wrap break-words font-medium">{prompts.at(-1)}</p>
                  <p className="mt-2 text-muted">{t(sampleReply)}</p>
                </div>
              )}
              <textarea ref={input} rows={2} value={draft} onChange={event => setDraft(event.target.value)}
                aria-label={t('Message the assistant')} placeholder={t('Ask the studio assistant…')}
                className={styles.input} onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
                }} />
              <button type="button" className={styles.close} aria-label={t('Close panel')} onClick={close}><X size={16} /></button>
              <div className="mt-2 flex items-center gap-2">
                <Menu align="start" trigger={<button type="button" className={styles.round} aria-label={t('Prompt ideas')} title={t('Prompt ideas')}><Plus size={18} /></button>}>
                  {ideas.map(idea => <MenuItem key={idea} onSelect={() => setDraft([draft.trimEnd(), t(idea)].filter(Boolean).join('\n'))}>{t(idea)}</MenuItem>)}
                </Menu>
                <button type="button" className={styles.tool} onClick={openSearch} title={t('Search projects, deliveries, people and files')}><Globe size={15} />{t('Search')}</button>
                <Link href="/assistant" className={styles.full}><Maximize2 size={14} />{t('Open full chat')}</Link>
                <button type="submit" className={styles.send} disabled={!draft.trim()} aria-label={t('Send')}><ArrowUp size={20} /></button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
