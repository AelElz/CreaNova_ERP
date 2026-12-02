import { getLang, locale, tr } from './i18n';

export function bytes(n: number | null | undefined) {
  const v = Number(n ?? 0);
  if (v < 1024) return `${v} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  let x = v;
  do {
    x /= 1024;
    i++;
  } while (x >= 1024 && i < units.length - 1);
  return `${x.toFixed(x >= 100 ? 0 : 1)} ${units[i]}`;
}

export function duration(sec: number | null | undefined) {
  if (!sec) return '';
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m % 60)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}


export function timeAgo(date: string | Date | null | undefined) {
  const rtf = typeof Intl !== 'undefined' ? new Intl.RelativeTimeFormat(getLang(), { numeric: 'auto' }) : null;
  if (!date || !rtf) return "—";
  const diff = (new Date(date).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return tr("just now");
  const steps: [number, number, Intl.RelativeTimeFormatUnit][] = [
    [3600, 60, "minute"], [86400, 3600, "hour"], [604800, 86400, "day"], [2629800, 604800, "week"], [31557600, 2629800, "month"],
  ];
  for (const [limit, unit, name] of steps) if (abs < limit) return rtf.format(Math.round(diff / unit), name);
  return rtf.format(Math.round(diff / 31557600), "year");
}

export function dateLabel(date: string | Date) {
  return new Date(date).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

export const brandLabel = (b: string) => (b === 'ROLL_STUDIO' ? 'Roll Studio' : 'CreaNova');

/** Labels are looked up at render time, so they follow the chosen language. */
const translated = (labels: Record<string, string>) => new Proxy(labels, { get: (o, k: string) => (k in o ? tr(o[k]) : undefined) });

export const typeLabel: Record<string, string> = translated({
  EDIT: 'Edited video',
  FOOTAGE: 'Raw footage',
  DESIGN: 'Design',
  DOCUMENT: 'Document',
  OTHER: 'Other',
});

export const statusLabel: Record<string, string> = translated({
  ACTIVE: 'Active',
  IN_REVIEW: 'In review',
  DELIVERED: 'Delivered',
  ARCHIVED: 'Archived',
});
