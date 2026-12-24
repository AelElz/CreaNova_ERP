'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clapperboard, Download, Inbox, ListChecks, ListPlus, MessageSquarePlus, MessagesSquare, SunMedium, Plus, Share, UploadCloud, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog } from './ui/dialog';
import { tr } from '@/lib/i18n';

type Tab = { href: string; label: string; icon: typeof SunMedium; badge?: number };

/** Phone-only bottom navigation — the main way to move around on a phone. */
export function MobileTabBar({ chatUnread, inboxUnread, myOpen, onCreate }: { chatUnread?: number; inboxUnread?: number; myOpen?: number; onCreate: () => void }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));
  const left: Tab[] = [
    { href: '/', label: tr('Today'), icon: SunMedium },
    { href: '/tasks', label: tr('Tasks'), icon: ListChecks, badge: myOpen },
  ];
  const right: Tab[] = [
    { href: '/chat', label: tr('Chat'), icon: MessagesSquare, badge: chatUnread },
    { href: '/inbox', label: tr('Inbox'), icon: Inbox, badge: inboxUnread },
  ];
  const item = (t: Tab) => {
    const active = isActive(t.href);
    return (
      <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined}
        className={cn('touch-press relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[.75rem] font-medium transition', active ? 'text-teal-600 dark:text-teal-300' : 'text-muted')}>
        <span className="relative">
          <t.icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.3 : 1.9} />
          {!!t.badge && (
            <span className={cn('absolute -right-2.5 -top-1.5 min-w-[17px] rounded-full px-1 text-center text-[.6875rem] font-bold leading-[17px] text-white ring-2 ring-canvas', t.href === '/tasks' ? 'bg-faint' : 'bg-teal-600')}>
              {t.badge > 99 ? '99+' : t.badge}
            </span>
          )}
        </span>
        {t.label}
      </Link>
    );
  };
  return (
    <nav aria-label={tr('Main')} style={{ viewTransitionName: 'app-tabs' }} className="glass-bar fixed inset-x-0 bottom-0 z-30 safe-bottom lg:hidden">
      <div className="mx-auto flex max-w-lg items-stretch px-1">
        {left.map(item)}
        <div className="flex flex-1 items-center justify-center">
          <button onClick={onCreate} aria-label={tr('Create')} className="touch-press flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-900/20 transition active:scale-95 dark:bg-teal-500">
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
            <button onClick={() => { onOpenChange(false); setTimeout(it.run, 120); }}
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
    <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-float animate-fade-up lg:hidden">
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
