'use client';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clapperboard, Download, FolderKanban, ListPlus, MessageSquarePlus, MessagesSquare, SunMedium, Plus, Share, UploadCloud, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptic, spring, type SpringHandle } from '@/lib/spring';
import { Dialog } from './ui/dialog';
import { NewDot } from './ui/new-dot';
import { Avatar } from './ui/misc';
import { useMe } from '@/lib/session';
import { tr } from '@/lib/i18n';

type Tab = { href: string; label: string; icon?: typeof SunMedium; news?: boolean };

/** The tabs from left to right: pages slide the same way the thumb moves. */
export const TAB_ORDER = ['/', '/projects', '/chat', '/you'];

/** Every page belongs to a tab; places without a tab of their own are found under "You". */
export function tabOf(pathname: string) {
  const area = pathname.split('/')[1];
  if (!area || area === 'inbox') return '/';
  if (area === 'projects' || area === 'deliveries') return '/projects';
  return area === 'chat' ? '/chat' : '/you';
}

/** Phone-only bottom navigation — a floating glass capsule, the main way to move around on a phone. */
export function MobileTabBar({ news, onCreate }: { news: { projects: boolean; chat: boolean; tasks: boolean }; onCreate: () => void }) {
  const pathname = usePathname();
  const me = useMe();
  // The drop leaves as soon as a tab is tapped; it does not wait for the page.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const isActive = (href: string) =>
    (tapped?.from === pathname ? tapped.href : tabOf(pathname)) === href;
  const left: Tab[] = [
    { href: '/', label: tr('Today'), icon: SunMedium },
    { href: '/projects', label: tr('Projects'), icon: FolderKanban, news: news.projects },
  ];
  const right: Tab[] = [
    { href: '/chat', label: tr('Chat'), icon: MessagesSquare, news: news.chat },
    { href: '/you', label: tr('You'), news: news.tasks },
  ];
  const slot = [...left, null, ...right].findIndex((t) => !!t && isActive(t.href)); // null = the "+" in the middle

  // One drop of glass moves between the five equal slots; 100 = one slot. It stretches with its speed.
  const drop = useRef<HTMLSpanElement>(null);
  const motion = useRef<SpringHandle | null>(null);
  const shown = useRef(-1);
  useLayoutEffect(() => {
    const el = drop.current;
    if (!el || slot < 0) { shown.current = -1; return; }
    const place = (x: number, speed = 0) => {
      const stretch = Math.min(Math.abs(speed) / 6000, 0.2);
      el.style.transform = `translateX(${x}%) scale(${1 + stretch}, ${1 - stretch * 0.45})`;
    };
    const to = slot * 100;
    if (shown.current < 0) place(to); // first time on a tab: simply be there
    else {
      const now = motion.current?.stop() ?? { value: shown.current * 100, velocity: 0 };
      const s = spring(now.value, to, { dampingRatio: 0.9, response: 0.26, velocity: now.velocity, onUpdate: (x) => place(x, motion.current?.velocity) });
      motion.current = s;
    }
    shown.current = slot;
  }, [slot]);
  useEffect(() => () => { motion.current?.stop(); }, []);

  const onTap = (e: MouseEvent, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // opens another browser tab
    if (href === pathname) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    haptic();
    setTapped({ href, from: pathname });
  };
  const item = (t: Tab) => {
    const active = isActive(t.href);
    return (
      <Link key={t.href} href={t.href} prefetch onClick={(e) => onTap(e, t.href)} aria-current={active ? 'page' : undefined}
        className={cn('relative flex items-center justify-center rounded-full transition-colors duration-100', active ? 'text-teal-600 dark:text-teal-300' : 'text-ink-2')}>
        <span className="tab-icon relative" data-active={active}>
          {t.icon
            ? <t.icon className="h-[26px] w-[26px]" strokeWidth={active ? 2.3 : 1.8} />
            : <Avatar user={me} size={28} className={cn('block text-center leading-7 ring-[1.5px] transition-shadow', active ? 'ring-teal-600 dark:ring-teal-300' : 'ring-ink/15')} />}
          <NewDot show={t.news} className="absolute -right-1 -top-0.5" />
        </span>
        <span className="sr-only">{t.label}</span>
      </Link>
    );
  };
  return (
    <nav aria-label={tr('Main')} style={{ viewTransitionName: 'app-tabs' }} className="glass-capsule tabbar-place fixed z-30 lg:hidden">
      <div className="relative grid h-full grid-cols-5">
        <span ref={drop} aria-hidden className={cn('pointer-events-none absolute inset-y-0 left-0 w-1/5 p-[5px] transition-opacity duration-200', slot < 0 && 'opacity-0')}>
          <span className="glass-drop block h-full rounded-full" />
        </span>
        {left.map(item)}
        <div className="flex items-center justify-center">
          <button onClick={onCreate} aria-label={tr('Create')} className="glass-create flex h-[46px] w-[46px] items-center justify-center rounded-full text-white transition-transform duration-100 active:scale-90">
            <Plus className="h-6 w-6" strokeWidth={2.4} />
          </button>
        </div>
        {right.map(item)}
      </div>
    </nav>
  );
}

/** The "+" sheet: every way to create something, in thumb reach. */
export function CreateSheet({ open, onOpenChange, actions }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  actions: { delivery: () => void; task: () => void; message: () => void; upload: () => void };
}) {
  const items = [
    { label: tr('New delivery'), hint: tr('Post an edit, footage or design'), icon: Clapperboard, run: actions.delivery, accent: true },
    { label: tr('New task'), hint: tr('Plan who does what, by when'), icon: ListPlus, run: actions.task },
    { label: tr('New message'), hint: tr('Direct message or group'), icon: MessageSquarePlus, run: actions.message },
    { label: tr('Upload to my files'), hint: tr('Rushes, photos, documents'), icon: UploadCloud, run: actions.upload },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('Create')} icon={<Plus className="h-[18px] w-[18px]" />}>
      <ul className="-mx-1 space-y-1">
        {items.map((it) => (
          <li key={it.label}>
            <button onClick={() => { onOpenChange(false); setTimeout(it.run, 30); }}
              className="touch-press flex w-full items-center gap-4 rounded-xl px-2 py-3 text-left hover:bg-hover">
              <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', it.accent ? 'bg-teal-600 text-white dark:bg-teal-500' : 'bg-teal-500/10 text-teal-600')}><it.icon className="h-5 w-5" /></span>
              <span><span className="block text-base font-semibold">{it.label}</span><span className="block text-sm text-muted">{it.hint}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** "Add to Home Screen" nudge on phones (iOS instructions, Android/Chrome native prompt). */
export function InstallBanner() {
  const [prompt, setPrompt] = useState<any>(null);
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
    let dismissed = false;
    try { dismissed = localStorage.getItem('cnh-install-dismissed') === '1'; } catch {}
    if (standalone || dismissed || !window.matchMedia('(max-width: 1023px)').matches) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setIos(isIos);
    if (isIos) setShow(true);
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e); setShow(true); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);
  if (!show) return null;
  const close = () => { setShow(false); try { localStorage.setItem('cnh-install-dismissed', '1'); } catch {} };
  return (
    <div className="fixed inset-x-3 bottom-[calc(var(--tabbar-space)+4px)] z-30 flex items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-float animate-fade-up lg:hidden">
      <img src="/icons/icon-192.png" alt="" className="h-11 w-11 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold">{tr('Install CreaNova Hub')}</p>
        <p className="text-xs text-muted">{ios ? <>{tr('Tap')} <Share className="inline h-3.5 w-3.5" /> {tr('then “Add to Home Screen”')}</> : tr('Open it like an app, full screen')}</p>
      </div>
      {!ios && prompt && (
        <button onClick={async () => { prompt.prompt(); await prompt.userChoice.catch(() => null); close(); }} className="flex h-10 items-center gap-1.5 rounded-xl bg-teal-500 px-3 text-sm font-semibold text-white"><Download className="h-4 w-4" />{tr('Install')}</button>
      )}
      <button onClick={close} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-hover" aria-label={tr('Dismiss')}><X className="h-4 w-4" /></button>
    </div>
  );
}
