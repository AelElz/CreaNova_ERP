'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { locale, plural } from '@/lib/i18n';

type News = { projects: number; tasks: number; messages: number; other: number };
const AWAY = 2 * 60_000; // a quick look at another app is not "coming back"
const SHOWN = 6000;

/** On opening the hub, or coming back to it: one small bubble under the bell with what came in meanwhile. */
export function WhatsNew({ userId, hidden, openBell }: { userId: string; hidden: boolean; openBell: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [news, setNews] = useState<News | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const key = `cnh-left-${userId}`;
    const left = () => { try { return Number(localStorage.getItem(key)); } catch { return 0; } };
    const leave = () => { try { localStorage.setItem(key, String(Date.now())); } catch {} };
    let gone = false;
    // The welcome screen and the question about notifications come first.
    const show = (n: News) => {
      if (document.body.hasAttribute('data-scroll-locked')) { timer.current = setTimeout(() => show(n), 400); return; }
      setNews(n);
      timer.current = setTimeout(() => setNews(null), SHOWN);
    };
    const look = () => {
      const since = left();
      clearTimeout(timer.current);
      api<News>(`/notifications/news${since ? `?since=${since}` : ''}`)
        .then((n) => {
          if (gone) return;
          leave(); // only now: news that failed to load is still news next time
          if (!(n.projects + n.tasks + n.messages + n.other)) return;
          // The app opens with what it saved last time: that is old now.
          for (const key of ['notifications', 'chat', 'tasks', 'projects']) void qc.invalidateQueries({ queryKey: [key] });
          show(n);
        })
        .catch(() => undefined); // the dots still tell
    };
    const onVisible = () => {
      if (document.visibilityState === 'hidden') leave();
      else if (Date.now() - left() > AWAY) look();
    };
    look();
    document.addEventListener('visibilitychange', onVisible);
    return () => { gone = true; clearTimeout(timer.current); document.removeEventListener('visibilitychange', onVisible); };
  }, [userId, qc]);

  if (!news || hidden) return null;
  const parts = [
    news.projects && plural(news.projects, '{n} new project', '{n} new projects'),
    news.tasks && plural(news.tasks, '{n} new task', '{n} new tasks'),
    news.messages && plural(news.messages, '{n} message', '{n} messages'),
    news.other && plural(news.other, '{n} notification', '{n} notifications'),
  ].filter((p): p is string => !!p);
  const only = parts.length === 1 && (news.messages ? '/chat' : news.projects ? '/projects' : news.tasks ? '/tasks' : null);
  const open = () => { setNews(null); if (only) router.push(only); else openBell(); };
  return (
    <div role="status" className="whats-new fixed right-2.5 z-30 max-w-[min(320px,calc(100vw-20px))] lg:right-4">
      <span aria-hidden className="absolute -top-1 right-4 h-3 w-3 rotate-45 rounded-[3px] bg-alert" />
      <button type="button" onClick={open} className="relative rounded-2xl bg-alert px-4 py-2.5 text-left text-sm font-semibold text-balance text-white shadow-float">
        {new Intl.ListFormat(locale(), { type: 'conjunction' }).format(parts)}
      </button>
    </div>
  );
}
