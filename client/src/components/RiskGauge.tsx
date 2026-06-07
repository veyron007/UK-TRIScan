import type { RiskTier } from '@shared/types';
import { riskHex } from '@/lib/theme';

export interface RiskGaugeProps {
  /** Risk score 0–100. */
  score: number;
  /** Diameter in pixels. Defaults to 120. */
  size?: number;
  /** Optional caption shown under the value. */
  label?: string;
}

function tierForScore(score: number): RiskTier {
  if (score >= 70) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
}

/**
 * Semicircular SVG gauge (0–100) coloured by the resulting risk tier. The arc
 * fills proportionally to the clamped score with a smooth stroke transition.
 */
export default function RiskGauge({ score, size = 120, label }: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  const tier = tierForScore(clamped);
  const color = riskHex(tier);

  // Geometry for a 180° (semicircular) arc.
  const stroke = Math.max(8, Math.round(size * 0.1));
  const radius = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const semiCircumference = Math.PI * radius; // length of the half arc
  const dashOffset = semiCircumference * (1 - clamped / 100);

  const height = size / 2 + stroke; // room for the bottom of the stroke + label

  return (
    <div
      className="inline-flex flex-col items-center"
      role="img"
      aria-label={`Risk score ${Math.round(clamped)} of 100, ${tier} tier`}
    >
      <svg width={size} height={height} viewBox={`0 0 ${size} ${height}`}>
        {/* Track */}
        <path
          d={`M ${stroke / 2} ${cy} A ${radius} ${radius} 0 0 1 ${
            size - stroke / 2
          } ${cy}`}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {/* Value arc */}
        <path
          d={`M ${stroke / 2} ${cy} A ${radius} ${radius} 0 0 1 ${
            size - stroke / 2
          } ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={semiCircumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.4,0,0.2,1)' }}
        />
        {/* Value text */}
        <text
          x={cx}
          y={cy - size * 0.04}
          textAnchor="middle"
          fontSize={size * 0.26}
          fontWeight={700}
          fill={color}
        >
          {Math.round(clamped)}
        </text>
        <text
          x={cx}
          y={cy + size * 0.12}
          textAnchor="middle"
          fontSize={size * 0.1}
          fontWeight={600}
          fill="#64748b"
        >
          / 100
        </text>
      </svg>
      {label ? (
        <span className="mt-1 text-xs font-semibold text-slate-500">
          {label}
        </span>
      ) : null}
    </div>
  );
}
