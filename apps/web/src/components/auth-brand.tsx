import { Clapperboard, FolderKanban, Sparkles, UploadCloud } from 'lucide-react';
import { tr } from '@/lib/i18n';

/** Teal brand side of the sign-in and sign-up pages (large screens only). */
export function AuthBrand() {
  return (
    <section className="brand-sidebar relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
      <div className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-white/10 blur-3xl" />
      <div className="absolute -bottom-40 -left-20 h-[26rem] w-[26rem] rounded-full bg-teal-900/30 blur-3xl" />
      <div className="relative flex items-center gap-3">
        <img src="/logo-white.svg" alt="" className="h-10 w-10" />
        <span className="text-lg font-semibold tracking-tight">CreaNova <span className="font-normal text-white/80">& Roll Studio</span></span>
      </div>
      <div className="relative my-auto max-w-md">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-medium backdrop-blur">
          <Sparkles className="h-3.5 w-3.5 text-[#fcdccd]" /> {tr('Team Hub')}
        </p>
        <h1 className="headline text-5xl leading-[1.05]">
          {tr('Every edit.')}<br />{tr('Every shoot.')}<br /><span className="eyebrow font-normal text-[#fcdccd]">{tr('One place.')}</span>
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-white/90">
          {tr('Post your deliveries, keep your footage organised and let the whole studio see the latest work — no more lost Drive links.')}
        </p>
        <ul className="mt-10 space-y-4 text-base">
          {[
            [UploadCloud, 'Upload once — it lands in the right Drive folder'],
            [Clapperboard, 'A live feed of every video pushed today'],
            [FolderKanban, 'Projects, versions and reviews, all tracked'],
          ].map(([Icon, text], i) => {
            const I = Icon as typeof UploadCloud;
            return (
              <li key={i} className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><I className="h-[18px] w-[18px]" /></span>
                {tr(text as string)}
              </li>
            );
          })}
        </ul>
      </div>
      <p className="relative text-sm text-white/70">© {new Date().getFullYear()} CreaNova & Roll Studio</p>
    </section>
  );
}
