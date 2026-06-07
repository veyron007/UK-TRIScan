/**
 * UK-TRIScan — theme tokens
 * -------------------------
 * Central colour vocabulary shared by charts, badges and the network graph.
 * Hex tokens mirror tailwind.config.js so chart libs (which can't read Tailwind
 * classes) stay on-brand.
 */
import type { RiskTier, Sector, AlertSeverity } from '@shared/types';

/** Brand + semantic hex tokens. Keep in sync with tailwind.config.js. */
export const BRAND = {
  govdeep: '#0b3b6f',
  govblue: '#0e4d92',
  teal: '#0e9488',
  tealSoft: '#14b8a6',
  riskHigh: '#dc2626',
  riskMedium: '#f59e0b',
  riskLow: '#10b981',
  emerald: '#10b981',
  amber: '#f59e0b',
  red: '#dc2626',
  slate900: '#0f172a',
  slate700: '#334155',
  slate500: '#64748b',
  slate300: '#cbd5e1',
  slate100: '#f1f5f9',
  slate50: '#f8fafc',
  white: '#ffffff',
} as const;

/** Risk tier -> hex (for charts / SVG / graph rendering). */
export function riskColor(tier: RiskTier): string {
  switch (tier) {
    case 'High':
      return BRAND.riskHigh;
    case 'Medium':
      return BRAND.riskMedium;
    case 'Low':
      return BRAND.riskLow;
    default:
      return BRAND.slate500;
  }
}

/** Alias kept for call-site clarity; identical to riskColor. */
export function riskHex(tier: RiskTier): string {
  return riskColor(tier);
}

/** Risk tier -> Tailwind badge classes (bg + text + ring) for pills/badges. */
export function riskBgClass(tier: RiskTier): string {
  switch (tier) {
    case 'High':
      return 'bg-red-50 text-red-700 ring-1 ring-red-200';
    case 'Medium':
      return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200';
    case 'Low':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-slate-200';
  }
}

/** Stable per-sector colour for charts / legends. */
export const SECTOR_COLORS: Record<Sector, string> = {
  Pharmaceuticals: '#0e4d92',
  'Auto Components': '#0e9488',
  FMCG: '#7c3aed',
  Packaging: '#d97706',
  Electronics: '#2563eb',
  'Hospitality/Hotels': '#db2777',
  'Real Estate': '#0891b2',
  'Timber/Wood': '#65a30d',
  'Transport/Logistics': '#ea580c',
  Trading: '#475569',
};

/** Alert severity -> hex (for dot / accent rendering). */
export function severityColor(sev: AlertSeverity): string {
  switch (sev) {
    case 'Critical':
      return BRAND.red;
    case 'High':
      return BRAND.amber;
    case 'Medium':
      return BRAND.teal;
    case 'Info':
      return BRAND.slate500;
    default:
      return BRAND.slate500;
  }
}
