'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useT } from '@/lib/i18n';

type InstallPrompt = Event & { prompt(): Promise<void> };

export function PhoneInstall({ lanAddress }: { lanAddress?: string }) {
  const t = useT();
  const [link, setLink] = useState('');
  const [local, setLocal] = useState(false);
  const [insecure, setInsecure] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const url = new URL('/install', window.location.origin);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (loopback && lanAddress) url.hostname = lanAddress;
    if (!loopback || lanAddress) setLink(url.href);
    setLocal(loopback && !!lanAddress);
    setInsecure(url.protocol !== 'https:');
    setInstalled(matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone);

    function onPrompt(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    function onInstalled() { setInstalled(true); setPrompt(null); }
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [lanAddress]);

  async function install() {
    if (!prompt) return;
    setPrompt(null);
    try { await prompt.prompt(); } catch { /* Manual browser steps remain available. */ }
  }

  return (
    <main className="grid min-h-svh place-items-center bg-frame p-4">
      <section className="w-full max-w-md rounded-3xl border border-line bg-card p-6 shadow-card sm:p-8">
        <img src="/icons/icon-192.png" alt="" width={56} height={56} className="mb-5 rounded-xl" />
        <h1 className="text-2xl font-semibold tracking-tight">{t('Install CreaNova Hub')}</h1>
        <div className="hidden lg:block">
          {link ? <>
            <p className="mt-2 text-sm text-muted">{t('Scan with your phone camera.')}</p>
            <div className="my-5 w-fit rounded-xl border border-line bg-white p-2"><QRCodeSVG value={link} size={192} marginSize={4} title={t('Phone installation link')} /></div>
            <a href={link} className="break-all text-sm text-teal-600 underline">{link}</a>
            {local && <p className="mt-2 text-sm text-muted">{t('Connect your phone to the same Wi-Fi as this computer.')}</p>}
          </> : <p className="mt-3 text-sm">{t('Open this page using the studio’s web address to get a phone link.')}</p>}
        </div>
        <div className="mt-4 lg:hidden">
          {installed ? <p role="status">{t('CreaNova Hub is installed on this phone.')}</p> : <>
            {prompt && <button type="button" onClick={install} className="mb-4 min-h-11 rounded-xl bg-teal-600 px-5 font-semibold text-card">{t('Install')}</button>}
            <h2 className="font-semibold">iPhone</h2>
            <p className="mb-4 text-sm leading-relaxed text-muted">{t('In Safari, open Share, choose Add to Home Screen, then tap Add.')}</p>
            <h2 className="font-semibold">Android</h2>
            <p className="text-sm leading-relaxed text-muted">{t('In Chrome, open the menu and choose Add to Home screen or Install app.')}</p>
          </>}
        </div>
        {insecure && !installed && <p className="mt-4 rounded-lg bg-surface p-3 text-sm text-muted">{t('Use the studio’s HTTPS address for full app installation. A local HTTP address is for browser access.')}</p>}
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-teal-600 hover:underline">{t('Open CreaNova Hub')} →</Link>
      </section>
    </main>
  );
}
