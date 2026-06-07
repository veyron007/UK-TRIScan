import { type ReactNode } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import clsx from 'clsx';

export type KpiAccent = 'blue' | 'teal' | 'red' | 'amber' | 'emerald';

export interface KpiTileProps {
  label: string;
  value: string;
  sub?: string;
  icon?: ReactNode;
  accent?: KpiAccent;
  trend?: { value: string; up: boolean };
}

const ACCENT: Record<
  KpiAccent,
  { chip: string; bar: string }
> = {
  blue: { chip: 'bg-govblue/10 text-govblue', bar: 'bg-govblue' },
  teal: { chip: 'bg-teal/10 text-teal', bar: 'bg-teal' },
  red: { chip: 'bg-red-50 text-red-600', bar: 'bg-red-500' },
  amber: { chip: 'bg-amber-50 text-amber-600', bar: 'bg-amber-500' },
  emerald: { chip: 'bg-emerald-50 text-emerald-600', bar: 'bg-emerald-500' },
};

/**
 * Headline metric tile: large value, label, optional icon chip + accent bar,
 * optional trend indicator. Used across the dashboard.
 */
export default function KpiTile({
  label,
  value,
  sub,
  icon,
  accent = 'blue',
  trend,
}: KpiTileProps) {
  const a = ACCENT[accent];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg">
      <span className={clsx('absolute inset-x-0 top-0 h-1', a.bar)} />
      <div className="flex items-start justify-between gap-3">
        <p className="stat-label">{label}</p>
        {icon ? (
          <span
            className={clsx(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
              a.chip,
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        {value}
      </p>
      <div className="mt-1.5 flex items-center gap-2">
        {trend ? (
          <span
            className={clsx(
              'inline-flex items-center gap-1 text-xs font-semibold',
              trend.up ? 'text-emerald-600' : 'text-red-600',
            )}
          >
            {trend.up ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" />
            )}
            {trend.value}
          </span>
        ) : null}
        {sub ? <span className="text-xs text-slate-500">{sub}</span> : null}
      </div>
    </div>
  );
}
