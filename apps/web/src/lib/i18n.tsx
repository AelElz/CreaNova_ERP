'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { fr } from './i18n-fr';

/**
 * Interface language. English is the source text: every string is written in English in the code
 * and wrapped in t(); the French table maps that exact English text to French. A string missing
 * from the table simply shows in English, so nothing ever breaks while translations catch up.
 *
 * The choice is per person and per device (localStorage), changed only from Settings → Language.
 */
export type Lang = 'en' | 'fr';
const KEY = 'cnh-lang';
type Vars = Record<string, string | number>;

let current: Lang = 'en';
/** The active language, for code outside React components (toasts, formatters). */
export const getLang = () => current;
export const locale = () => (current === 'fr' ? 'fr-FR' : 'en-GB');
/** Tests only: switch the language without React. */
export const __setLangForTest = (l: Lang) => {
  current = l;
};

function translate(lang: Lang, s: string, vars?: Vars) {
  let out = lang === 'fr' ? fr[s] ?? s : s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** Translate outside a component (toasts, error messages). Inside components prefer useT() so the text re-renders on change. */
export const tr = (s: string, vars?: Vars) => translate(current, s, vars);

/** Picks the right plural: plural(n, '{n} file', '{n} files'). French treats 0 and 1 as singular. */
export function plural(n: number, one: string, many: string, vars?: Vars) {
  const single = current === 'fr' ? n <= 1 : n === 1;
  return tr(single ? one : many, { n, ...vars });
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => undefined });
export const useLang = () => useContext(Ctx);

/** `const t = useT(); t('Save')` — re-renders when the language changes. */
export function useT() {
  const { lang } = useContext(Ctx);
  return useCallback((s: string, vars?: Vars) => translate(lang, s, vars), [lang]);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  useEffect(() => {
    let saved: Lang = 'en';
    try {
      saved = localStorage.getItem(KEY) === 'fr' ? 'fr' : 'en';
    } catch {}
    current = saved;
    document.documentElement.lang = saved;
    setLangState(saved);
  }, []);

  const setLang = useCallback((l: Lang) => {
    try {
      localStorage.setItem(KEY, l);
    } catch {}
    current = l;
    document.documentElement.lang = l;
    setLangState(l);
  }, []);

  // Keyed on the language so every screen, including text computed outside components, redraws at once.
  return <Ctx.Provider value={{ lang, setLang }}><LangRoot key={lang}>{children}</LangRoot></Ctx.Provider>;
}

function LangRoot({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
