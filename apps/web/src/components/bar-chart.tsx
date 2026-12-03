/** Minimal 14-day bar chart (SVG-free, CSS bars). Today's bar uses the orange accent. */
import { locale } from '@/lib/i18n';
export function BarChart({ data, height = 140 }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => {
        const last = i === data.length - 1;
        return (
          <div key={i} className="group flex flex-1 flex-col items-center justify-end gap-1.5" style={{ height: '100%' }}>
            <span className="text-[.75rem] font-medium tabular-nums text-muted opacity-0 transition group-hover:opacity-100">{d.value}</span>
            <div
              className={last ? 'w-full rounded-md bg-orange-500' : 'w-full rounded-md bg-teal-400/80 transition group-hover:bg-teal-500'}
              style={{ height: `${Math.max(4, (d.value / max) * (height - 40))}px` }}
              title={`${d.label}: ${d.value}`}
            />
            <span className="text-[.6875rem] text-faint">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', timeZone: 'UTC' });
