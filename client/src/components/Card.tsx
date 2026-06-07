import { type ReactNode } from 'react';
import clsx from 'clsx';

export interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * Rounded surface card with an optional header row (title + subtitle + actions).
 * Soft shadow, hairline border, generous padding.
 */
export default function Card({
  title,
  subtitle,
  actions,
  className,
  bodyClassName,
  children,
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || actions);

  return (
    <section
      className={clsx(
        'rounded-2xl border border-slate-200/70 bg-white shadow-card',
        className,
      )}
    >
      {hasHeader ? (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
            ) : null}
            {subtitle ? (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          ) : null}
        </header>
      ) : null}
      <div className={clsx('p-5', bodyClassName)}>{children}</div>
    </section>
  );
}
