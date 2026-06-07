import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

export interface ShimmerProps {
  className?: string;
}

/** A single shimmering placeholder block. Pass sizing via className. */
export function Shimmer({ className }: ShimmerProps) {
  return (
    <div
      className={clsx('shimmer rounded-lg bg-slate-200/60', className)}
      aria-hidden="true"
    />
  );
}

export interface LoadingProps {
  /** Optional message under the spinner. */
  message?: string;
  className?: string;
}

/** Full-area centred spinner for whole-screen / Suspense fallbacks. */
export function Loading({ message = 'Loading…', className }: LoadingProps) {
  return (
    <div
      className={clsx(
        'flex min-h-[40vh] w-full flex-col items-center justify-center gap-3 text-slate-500',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-7 w-7 animate-spin text-teal" />
      <span className="text-sm font-medium">{message}</span>
    </div>
  );
}

/** Card-shaped skeleton: header line + a few body lines. */
export function SkeletonCard({ className }: ShimmerProps) {
  return (
    <div
      className={clsx(
        'rounded-2xl border border-slate-200/70 bg-white p-5 shadow-card',
        className,
      )}
    >
      <Shimmer className="h-4 w-1/3" />
      <Shimmer className="mt-4 h-8 w-1/2" />
      <Shimmer className="mt-3 h-3 w-2/3" />
    </div>
  );
}

export interface SkeletonTableProps {
  rows?: number;
  cols?: number;
  className?: string;
}

/** Tabular skeleton with a header row and shimmering cells. */
export function SkeletonTable({
  rows = 6,
  cols = 5,
  className,
}: SkeletonTableProps) {
  return (
    <div
      className={clsx(
        'overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card',
        className,
      )}
    >
      <div
        className="grid gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }).map((_, c) => (
          <Shimmer key={`h-${c}`} className="h-3.5 w-2/3" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={`r-${r}`}
          className="grid gap-3 border-b border-slate-50 px-4 py-3 last:border-0"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <Shimmer key={`c-${r}-${c}`} className="h-3.5 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

export default Loading;
