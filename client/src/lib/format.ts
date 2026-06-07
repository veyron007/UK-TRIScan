/**
 * UK-TRIScan — formatting helpers
 * -------------------------------
 * Indian-locale money / number / date formatting. Pure, dependency-free,
 * deterministic. Money inputs are plain rupees (numbers) unless noted.
 */

const RUPEE = '₹'; // ₹

/** Indian digit grouping (lakh/crore: 2,2,3). Operates on a non-negative int. */
function groupIndian(intStr: string): string {
  if (intStr.length <= 3) return intStr;
  const last3 = intStr.slice(-3);
  const rest = intStr.slice(0, -3);
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${grouped},${last3}`;
}

/** Format a finite number with Indian grouping; falls back to "0" on bad input. */
function safeGroup(n: number): { sign: string; grouped: string } {
  if (!Number.isFinite(n)) return { sign: '', grouped: '0' };
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  return { sign, grouped: groupIndian(String(abs)) };
}

/** Full Indian-grouped rupees, e.g. inr(1524000000) -> "₹1,52,40,00,000". */
export function inr(n: number): string {
  const { sign, grouped } = safeGroup(n);
  return `${sign}${RUPEE}${grouped}`;
}

/**
 * Compact rupee string scaled to crore / lakh:
 *   1_524_000_000 -> "₹152.40 Cr"
 *   140_000_000   -> "₹14.00 Cr"
 *   4_500_000     -> "₹45.00 L"
 *   9_500         -> "₹9,500"
 */
export function compactInr(n: number): string {
  if (!Number.isFinite(n)) return `${RUPEE}0`;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e7) {
    const cr = abs / 1e7;
    return `${sign}${RUPEE}${groupIndian(String(Math.trunc(cr)))}.${twoDecimals(cr)} Cr`;
  }
  if (abs >= 1e5) {
    const l = abs / 1e5;
    return `${sign}${RUPEE}${groupIndian(String(Math.trunc(l)))}.${twoDecimals(l)} L`;
  }
  const { grouped } = safeGroup(abs);
  return `${sign}${RUPEE}${grouped}`;
}

/** Two-decimal fractional part (as a 2-char string) of a positive number. */
function twoDecimals(x: number): string {
  const frac = Math.round((x - Math.trunc(x)) * 100);
  // Handle rounding that carries (e.g. 152.999 -> "00"); trunc handled by caller.
  const safe = frac >= 100 ? 99 : frac;
  return String(safe).padStart(2, '0');
}

/** Number of crore as a grouped 2-dp string, e.g. crore(1524000000) -> "152.40". */
export function crore(n: number): string {
  if (!Number.isFinite(n)) return '0.00';
  const cr = n / 1e7;
  const sign = cr < 0 ? '-' : '';
  const abs = Math.abs(cr);
  const whole = Math.trunc(abs);
  const fixed = abs.toFixed(2);
  const fracPart = fixed.slice(fixed.indexOf('.') + 1);
  return `${sign}${groupIndian(String(whole))}.${fracPart}`;
}

/** Crore as a number, rounded to 2 decimals, e.g. croreNum(1524000000) -> 152.4. */
export function croreNum(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n / 1e7) * 100) / 100;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** Parse an ISO date/datetime into Y/M/D/h/m without timezone drift. */
function parseIso(iso: string): {
  y: number; mo: number; d: number; h: number; mi: number; valid: boolean;
} {
  const fallback = { y: 0, mo: 0, d: 0, h: 0, mi: 0, valid: false };
  if (typeof iso !== 'string' || iso.length < 10) return fallback;
  const m = iso.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/,
  );
  if (!m) return fallback;
  return {
    y: Number(m[1]),
    mo: Number(m[2]),
    d: Number(m[3]),
    h: m[4] ? Number(m[4]) : 0,
    mi: m[5] ? Number(m[5]) : 0,
    valid: true,
  };
}

/** "2026-06-07" -> "07 Jun 2026". */
export function formatDate(iso: string): string {
  const p = parseIso(iso);
  if (!p.valid) return '—';
  const day = String(p.d).padStart(2, '0');
  const mon = MONTHS[p.mo - 1] ?? '???';
  return `${day} ${mon} ${p.y}`;
}

/** "2026-06-07T09:30:00Z" -> "07 Jun 2026, 09:30". */
export function formatDateTime(iso: string): string {
  const p = parseIso(iso);
  if (!p.valid) return '—';
  const day = String(p.d).padStart(2, '0');
  const mon = MONTHS[p.mo - 1] ?? '???';
  const hh = String(p.h).padStart(2, '0');
  const mm = String(p.mi).padStart(2, '0');
  return `${day} ${mon} ${p.y}, ${hh}:${mm}`;
}

/**
 * Human "time ago" relative to `now` (deterministic when `now` is supplied;
 * otherwise uses the wall clock). Both args are ISO strings.
 */
export function timeAgo(iso: string, now?: string): string {
  const then = Date.parse(iso);
  const ref = now ? Date.parse(now) : Date.now();
  if (!Number.isFinite(then) || !Number.isFinite(ref)) return '—';
  let diff = Math.max(0, Math.round((ref - then) / 1000)); // seconds
  if (diff < 60) return `${diff}s ago`;
  diff = Math.floor(diff / 60);
  if (diff < 60) return `${diff}m ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
  const days = Math.floor(diff / 1440);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

/** Percentage string, e.g. pct(0.1234) -> "12.3%". Input is a ratio (0..1). */
export function pct(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '0%';
  return `${(n * 100).toFixed(digits)}%`;
}

/** Indian digit grouping for plain counts, e.g. numberGroup(1250000) -> "12,50,000". */
export function numberGroup(n: number): string {
  const { sign, grouped } = safeGroup(n);
  return `${sign}${grouped}`;
}
