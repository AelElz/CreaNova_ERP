'use client';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Camera, CheckCircle2, ChevronDown } from 'lucide-react';
import { api, ApiError, friendlyError } from '@/lib/api';
import { AuthBrand } from '@/components/auth-brand';
import { SocialSignIn } from '@/components/social-sign-in';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { getLang, useLang, useT } from '@/lib/i18n';
import { countryList, DEFAULT_COUNTRY, dialCode, parsePhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX = 8 * 1024 * 1024;
const EMPTY = { firstName: '', lastName: '', email: '', password: '', role: '', phone: '' };

export default function SignupPage() {
  const t = useT();
  const { lang } = useLang();
  // Filled in the browser only: the server's country names can differ, which breaks hydration.
  const [countries, setCountries] = useState([{ code: DEFAULT_COUNTRY, name: DEFAULT_COUNTRY as string, dial: dialCode(DEFAULT_COUNTRY) }]);
  useEffect(() => setCountries(countryList(lang)), [lang]);
  const [country, setCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [step, setStep] = useState<0 | 1>(0);
  const [form, setForm] = useState(EMPTY);
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [roles, setRoles] = useState<{ key: string; label: string }[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [height, setHeight] = useState<number>();
  const pages = [useRef<HTMLFormElement>(null), useRef<HTMLFormElement>(null)];
  const firstField = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];
  const confirmField = useRef<HTMLInputElement>(null);
  const phoneField = useRef<HTMLInputElement>(null);
  const moved = useRef(false);

  // Only complain once they have typed as much as the first password (or something different).
  const mismatch = !!confirm && confirm !== form.password && !form.password.startsWith(confirm);

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function loadRoles() {
    api<{ key: string; label: string }[]>('/auth/signup/roles').then(setRoles).catch((e) => setError(friendlyError(e)));
  }
  useEffect(loadRoles, []);

  useEffect(() => {
    if (!photo) return setPreview('');
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // The two pages sit side by side; the window follows the height of the visible one.
  useLayoutEffect(() => {
    const el = pages[step].current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, sent]);

  useEffect(() => {
    if (moved.current) firstField[step].current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function go(to: 0 | 1) {
    moved.current = true;
    setError('');
    setStep(to);
    if (to === 1 && !roles.length) loadRoles();
  }

  function next(e: FormEvent) {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) return setError(t('Enter your first and last name.'));
    go(1);
  }

  /** Shows the number the usual way, and follows its country when it was typed with a code (+33…). */
  function tidyPhone() {
    const p = parsePhone(form.phone, country);
    if (!p) return;
    setCountry(p.country);
    setForm((f) => ({ ...f, phone: p.local }));
  }

  function choosePhoto(file?: File) {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError(t('The photo must be JPG, PNG or WebP'));
    if (file.size > PHOTO_MAX) return setError(t('This photo is too big. The limit is 8 MB.'));
    setError('');
    setPhoto(file);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.password !== confirm) {
      confirmField.current?.focus();
      return setError(t('The two passwords don’t match.'));
    }
    const phone = parsePhone(form.phone, country)?.number;
    if (!phone) {
      phoneField.current?.focus();
      return setError(t('This phone number is not valid for the chosen country'));
    }
    setError('');
    setLoading(true);
    try {
      const body = new FormData();
      for (const [k, v] of Object.entries({ ...form, phone })) body.append(k, v);
      body.append('terms', String(terms));
      body.append('lang', getLang());
      if (photo) body.append('photo', photo);
      await api('/auth/signup', { method: 'POST', body });
      setSent(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429 ? t('Too many attempts — wait a few minutes and try again.')
          : err instanceof ApiError && err.status > 0 && err.status < 500 ? t(err.message)
          : friendlyError(err),
      );
    } finally {
      setLoading(false);
    }
  }

  const alert = error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-600 dark:bg-red-500/15 dark:text-red-300">{error}</p>;
  const page = (i: 0 | 1) => cn(
    'w-1/2 shrink-0 space-y-4 self-start px-1 pb-1 transition-opacity duration-300 ease-out',
    step === i ? 'opacity-100' : 'opacity-0',
  );

  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <title>{`${t('Create an account')} · CreaNova Hub`}</title>
      <AuthBrand />
      {/* min-w-0: the sliding two-step form must not stretch the page on phones */}
      <section className="flex min-w-0 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm animate-fade-up">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <img src="/logo.svg" alt="" className="h-10 w-10" />
            <span className="text-lg font-semibold tracking-tight">CreaNova Hub</span>
          </div>

          {sent ? (
            <div role="status" className="animate-fade-up">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600"><CheckCircle2 className="h-6 w-6" /></div>
              <h2 className="headline text-[32px]">{t('Request sent')}</h2>
              <p className="mt-2 text-base text-ink-2">{t('Thank you, {name}. A studio admin will check your request. Once it is approved, sign in with your e-mail and the password you chose.', { name: form.firstName.trim() })}</p>
              <Link href="/login" className="mt-6 inline-flex font-medium text-teal-600 hover:underline">{t('Back to sign in')}</Link>
            </div>
          ) : (
            <>
              <h2 className="headline text-[32px]">{t('Create an account')}</h2>
              <p className="mt-1 text-base text-muted" aria-live="polite">{step === 0 ? t('Step 1 of 2 · Your name') : t('Step 2 of 2 · Your details')}</p>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-surface" aria-hidden>
                <div className="h-full origin-left rounded-full bg-teal-500 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)]" style={{ transform: `scaleX(${step === 0 ? 0.5 : 1})` }} />
              </div>

              {/* -mx-1 / px-1 leaves room for the focus rings inside the clipped window */}
              <div className="-mx-1 mt-6 overflow-hidden transition-[height] duration-[450ms] ease-[cubic-bezier(.22,1,.36,1)]" style={{ height }}>
                <div className="flex w-[200%] transition-transform duration-[450ms] ease-[cubic-bezier(.22,1,.36,1)]" style={{ transform: `translateX(${step * -50}%)` }}>
                  <form ref={pages[0]} onSubmit={next} inert={step !== 0} className={page(0)}>
                    <Field label={t('First name')}><Input ref={firstField[0]} autoComplete="given-name" value={form.firstName} onChange={set('firstName')} required maxLength={40} className="h-12" /></Field>
                    <Field label={t('Last name')}><Input autoComplete="family-name" value={form.lastName} onChange={set('lastName')} required maxLength={38} className="h-12" /></Field>
                    {step === 0 && alert}
                    <Button type="submit" size="lg" className="w-full justify-center">{t('Continue')} <ArrowRight className="h-4 w-4" /></Button>
                  </form>

                  <form ref={pages[1]} onSubmit={submit} inert={step !== 1} className={page(1)}>
                    <Field label={t('E-mail')}><Input ref={firstField[1]} type="email" autoComplete="email" value={form.email} onChange={set('email')} required maxLength={254} className="h-12" /></Field>
                    <Field label={t('Password')} hint={t('At least 8 characters. You will sign in with it.')}><PasswordInput autoComplete="new-password" value={form.password} onChange={set('password')} required minLength={8} maxLength={128} className="h-12" /></Field>
                    <Field label={t('Confirm password')} hint={mismatch ? <span className="text-red-600 dark:text-red-300">{t('The two passwords don’t match.')}</span> : undefined}>
                      <PasswordInput ref={confirmField} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch} required maxLength={128} className="h-12" />
                    </Field>
                    <Field label={t('Role')}>
                      <Select value={form.role} onChange={set('role')} required className="h-12">
                        <option value="" disabled>{t('Choose your role')}</option>
                        {roles.map((r) => <option key={r.key} value={r.key}>{t(r.label)}</option>)}
                      </Select>
                    </Field>
                    <div>
                      <label htmlFor="phone" className="text-sm font-medium text-ink-2">{t('Phone number')}</label>
                      <div className="mt-1.5 flex gap-2">
                        {/* The list shows full country names; closed, only the short code and dial code. */}
                        <div className="relative flex h-12 w-[7.25rem] shrink-0 items-center justify-between rounded-lg border border-line bg-card px-3 text-base focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20">
                          <span aria-hidden><span className="text-muted">{country}</span> {dialCode(country)}</span>
                          <ChevronDown aria-hidden className="h-4 w-4 text-muted" />
                          <select aria-label={t('Country')} autoComplete="country" value={country} onChange={(e) => setCountry(e.target.value as CountryCode)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                            {countries.map((c) => <option key={c.code} value={c.code}>{c.name} ({c.dial})</option>)}
                          </select>
                        </div>
                        <Input id="phone" ref={phoneField} type="tel" autoComplete="tel" placeholder={country === 'MA' ? '0624 12 34 56' : undefined} value={form.phone} onChange={set('phone')} onBlur={tidyPhone} required maxLength={24} className="h-12 min-w-0 flex-1" />
                      </div>
                    </div>
                    <div>
                      <span className="text-sm font-medium text-ink-2">{t('Photo (optional)')}</span>
                      <label className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-line p-3 transition-colors hover:bg-hover focus-within:ring-2 focus-within:ring-teal-500/40">
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface text-muted">
                          {preview ? <img src={preview} alt="" className="h-full w-full animate-fade-in object-cover" /> : <Camera className="h-5 w-5" />}
                        </span>
                        <span className="min-w-0 text-sm">
                          <span className="block truncate font-medium text-ink">{photo ? photo.name : t('Choose a photo')}</span>
                          <span className="block text-muted">{photo ? t('Click to change it') : t('JPG, PNG or WebP, up to 8 MB')}</span>
                        </span>
                        <input type="file" accept={PHOTO_TYPES.join(',')} aria-label={t('Photo (optional)')} onChange={(e) => { choosePhoto(e.target.files?.[0]); e.target.value = ''; }} className="sr-only" />
                      </label>
                    </div>
                    <label className="flex items-start gap-2.5 text-sm text-ink-2">
                      <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required className="mt-0.5 h-4 w-4 shrink-0 accent-teal-500" />
                      <span>{t('I have read and accept the')} <Link href="/terms" target="_blank" className="font-medium text-teal-600 hover:underline">{t('terms and conditions')}</Link></span>
                    </label>
                    {step === 1 && alert}
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" size="lg" onClick={() => go(0)} disabled={loading}><ArrowLeft className="h-4 w-4" /> {t('Back')}</Button>
                      <Button type="submit" size="lg" loading={loading} disabled={!terms} className="flex-1 justify-center">{t('Create account')}</Button>
                    </div>
                  </form>
                </div>
              </div>
              {step === 0 && (
                <div className="animate-fade-in">
                  <div className="my-6 flex items-center gap-3 text-xs text-faint">
                    <span className="h-px flex-1 bg-line" /> {t('or')} <span className="h-px flex-1 bg-line" />
                  </div>
                  <SocialSignIn />
                </div>
              )}
              <p className="mt-8 text-center text-sm text-muted">{t('Already have an account?')} <Link href="/login" className="font-medium text-teal-600 hover:underline">{t('Sign in')}</Link></p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
