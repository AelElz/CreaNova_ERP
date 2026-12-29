import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

export type { CountryCode };
export const DEFAULT_COUNTRY: CountryCode = 'MA';
export const dialCode = (c: CountryCode) => `+${getCountryCallingCode(c)}`;

/** Every country with its dial code, named and sorted in the interface language. */
export function countryList(lang: string) {
  const names = new Intl.DisplayNames([lang], { type: 'region' });
  return getCountries()
    .map((code) => ({ code, name: names.of(code) ?? code, dial: dialCode(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

/**
 * Reads a number typed for a country: with Morocco chosen, 0624123456 and 624123456 are both
 * +212624123456. A number typed with its own code (+33…) keeps that code, whatever is chosen.
 */
export function parsePhone(input: string, country: CountryCode) {
  const p = parsePhoneNumberFromString(input, country);
  return p?.isValid() ? { number: p.number as string, local: p.formatNational(), country: p.country ?? country } : null;
}

/** +212624123456 → +212 6 24 12 34 56 (left as it is when it can't be read) */
export const formatPhone = (number: string) => parsePhoneNumberFromString(number)?.formatInternational() ?? number;
