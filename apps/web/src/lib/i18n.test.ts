import { describe, expect, it, beforeEach } from 'vitest';
import { fr } from './i18n-fr';

async function load(lang: 'en' | 'fr') {
  const mod = await import('./i18n');
  mod.__setLangForTest(lang);
  return mod;
}

describe('French dictionary', () => {
  it('has no empty translations', () => {
    const empty = Object.entries(fr).filter(([, v]) => !v.trim());
    expect(empty).toEqual([]);
  });

  it('keeps every {placeholder} of the English text', () => {
    const broken = Object.entries(fr).filter(([en, f]) => {
      const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
      return vars(en) !== vars(f);
    });
    expect(broken).toEqual([]);
  });
});

describe('tr / plural', () => {
  beforeEach(async () => (await load('en')).__setLangForTest('en'));

  it('returns English and fills variables', async () => {
    const { tr } = await load('en');
    expect(tr('Delete “{name}”?', { name: 'Rushes' })).toBe('Delete “Rushes”?');
    expect(tr('A string nobody translated')).toBe('A string nobody translated');
  });

  it('translates to French and falls back to English when a string is missing', async () => {
    const m = await load('fr');
    m.__setLangForTest('fr');
    expect(m.tr('Delete “{name}”?', { name: 'Rushes' })).toBe('Supprimer « Rushes » ?');
    expect(m.tr('A string nobody translated')).toBe('A string nobody translated');
    expect(m.locale()).toBe('fr-FR');
  });

  it('uses the French plural rule (0 and 1 are singular)', async () => {
    const m = await load('fr');
    m.__setLangForTest('fr');
    expect(m.plural(0, '{n} file', '{n} files')).toBe('0 fichier');
    expect(m.plural(1, '{n} file', '{n} files')).toBe('1 fichier');
    expect(m.plural(2, '{n} file', '{n} files')).toBe('2 fichiers');
    m.__setLangForTest('en');
    expect(m.plural(0, '{n} file', '{n} files')).toBe('0 files');
    expect(m.plural(1, '{n} file', '{n} files')).toBe('1 file');
  });
});
