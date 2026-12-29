import { describe, expect, it } from 'vitest';
import { countryList, formatPhone, parsePhone } from './phone';

describe('phone numbers', () => {
  it('adds the code of the chosen country', () => {
    for (const s of ['0624123456', '06 24 12 34 56', '624123456', '+212624123456', '00212624123456']) expect(parsePhone(s, 'MA')?.number).toBe('+212624123456');
    expect(parsePhone('06 12 34 56 78', 'FR')?.number).toBe('+33612345678');
    expect(parsePhone('(213) 373-4253', 'US')?.number).toBe('+12133734253');
  });
  it('switches country when the number carries another code', () => {
    expect(parsePhone('+33612345678', 'MA')).toMatchObject({ number: '+33612345678', country: 'FR' });
  });
  it('refuses numbers that are wrong for the country', () => {
    for (const s of ['062412345', '06241234567', '', 'abc']) expect(parsePhone(s, 'MA')).toBeNull();
  });
  it('can read back what it shows', () => {
    const p = parsePhone('0624123456', 'MA')!;
    expect(parsePhone(p.local, p.country)?.number).toBe(p.number);
    expect(formatPhone(p.number)).toMatch(/^\+212 /);
    expect(formatPhone('not a number')).toBe('not a number');
  });
  it('lists countries in the interface language', () => {
    expect(countryList('fr').find((c) => c.code === 'MA')).toEqual({ code: 'MA', name: 'Maroc', dial: '+212' });
    expect(countryList('en').length).toBeGreaterThan(200);
  });
});
