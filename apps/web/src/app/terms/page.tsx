'use client';
import Link from 'next/link';
import { useT } from '@/lib/i18n';

const SECTIONS: [string, string][] = [
  ['Who can use the hub', 'CreaNova Hub is the private workspace of CreaNova & Roll Studio, for its team and the people it works with. A studio admin approves every new account and can refuse a request.'],
  ['Your account', 'Give correct information about yourself. Keep your password private and do not share your account. Tell a studio admin quickly if you think someone else is using it.'],
  ['What you upload', 'Only upload files that you have the right to use and share. Do not upload anything illegal or harmful, or anything that breaks another person’s rights.'],
  ['Confidentiality', 'Projects, client files and conversations in the hub are private. Do not share them outside the studio without permission.'],
  ['Information we keep', 'We keep your name, e-mail, phone number, role and photo, together with the files, messages and activity you create in the hub. We use them to run the hub and organise the studio’s work.'],
  ['How you use the hub', 'The hub records what you do in it, such as deliveries, reviews and comments, and when you last opened it. We do not ask for your location, show advertising or use outside tracking.'],
  ['Notifications on your devices', 'Notifications are optional: we send them only to devices where you accepted them. For each one we store its notification address, encrypted, until you turn notifications off or sign out there. Notifications travel encrypted through the service of your device or browser (Apple, Google, Mozilla or Microsoft). They say who did what and can name a file, task, project or chat, but never contain the text of a message.'],
  ['Who can see it', 'Team members can see your name, e-mail, role and photo. Your phone number is shown to studio admins only. A project you keep “Only for me” is hidden from everyone else in the hub, admins included, until you publish it. Your password is stored encrypted and nobody can read it.'],
  ['Changing or deleting your information', 'Ask a studio admin if you want to see, correct or delete your information. If your request is refused, the details you sent in the form are deleted.'],
  ['Closing an account', 'The studio can disable an account when someone leaves the team or does not follow these terms.'],
];

export default function TermsPage() {
  const t = useT();
  return (
    <main className="min-h-svh bg-surface px-4 py-10">
      <title>{`${t('Terms and conditions')} · CreaNova Hub`}</title>
      <div className="mx-auto w-full max-w-2xl animate-fade-up">
        <Link href="/login" className="mb-8 flex items-center gap-2.5">
          <img src="/logo.svg" alt="" className="h-9 w-9" />
          <span className="text-lg font-semibold tracking-tight">CreaNova Hub</span>
        </Link>
        <article className="rounded-3xl border border-line/60 bg-card p-7 shadow-card">
          <h1 className="headline text-[26px]">{t('Terms and conditions')}</h1>
          {SECTIONS.map(([title, text]) => (
            <section key={title} className="mt-6">
              <h2 className="headline text-lg">{t(title)}</h2>
              <p className="mt-1 text-base leading-relaxed text-ink-2">{t(text)}</p>
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}
