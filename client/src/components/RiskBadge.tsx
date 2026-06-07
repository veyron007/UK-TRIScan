import clsx from 'clsx';
import type { RiskTier } from '@shared/types';
import { riskBgClass } from '@/lib/theme';

export interface RiskBadgeProps {
  tier: RiskTier;
  score?: number;
  size?: 'sm' | 'md';
}

/** Colour-coded risk pill. Shows the tier and, optionally, the numeric score. */
export default function RiskBadge({ tier, score, size = 'md' }: RiskBadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full font-semibold',
        riskBgClass(tier),
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
      )}
    >
      <span
        className={clsx(
          'rounded-full',
          size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2',
          tier === 'High'
            ? 'bg-red-500'
            : tier === 'Medium'
              ? 'bg-amber-500'
              : 'bg-emerald-500',
        )}
      />
      {tier}
      {typeof score === 'number' ? (
        <span className="opacity-70">· {Math.round(score)}</span>
      ) : null}
    </span>
  );
}
