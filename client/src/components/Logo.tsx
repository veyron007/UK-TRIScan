import type { CSSProperties } from 'react';

export interface LogoProps {
  /** Pixel size of the square emblem. Defaults to 36. */
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Placeholder government-style emblem for UK-TRIScan: a brand circle enclosing a
 * stylised Himalayan mountain / triangle motif. Deliberately NOT a real state
 * emblem — synthetic mark for this demo only.
 */
export default function Logo({ size = 36, className, style }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="UK-TRIScan emblem"
      className={className}
      style={style}
    >
      <defs>
        <linearGradient id="uktri-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0b3b6f" />
          <stop offset="100%" stopColor="#0e4d92" />
        </linearGradient>
        <linearGradient id="uktri-peak" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#0e9488" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      {/* Outer brand ring */}
      <circle cx="24" cy="24" r="22" fill="url(#uktri-ring)" />
      <circle cx="24" cy="24" r="22" fill="none" stroke="#14b8a6" strokeWidth="1.5" opacity="0.6" />
      {/* Back peak */}
      <path d="M9 33 L20 16 L29 33 Z" fill="url(#uktri-peak)" opacity="0.55" />
      {/* Front peak with snow cap */}
      <path d="M18 34 L29 14 L40 34 Z" fill="url(#uktri-peak)" />
      <path d="M29 14 L25 21 L29 19 L33 21 Z" fill="#ffffff" opacity="0.92" />
      {/* Base line */}
      <rect x="9" y="33" width="31" height="2" rx="1" fill="#ffffff" opacity="0.85" />
    </svg>
  );
}
