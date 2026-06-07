/**
 * riskEngine.ts — THE UK-TRIScan RISK MODEL
 * ==================================================================
 * READ THIS FIRST (notes for the Commissionerate's technical staff)
 * ------------------------------------------------------------------
 * The dashboard presents this as an "AI / ML tax-revenue-intelligence
 * model". In engineering terms it is a TRANSPARENT, DETERMINISTIC, weighted
 * rule engine — and we keep it that way ON PURPOSE:
 *
 *   • Explainability: tax demands must be defensible before the appellate
 *     authority. A black-box neural net cannot produce a legally citable
 *     reason. Every point this engine assigns is attributable to a named
 *     rule with the exact rupee figure that triggered it.
 *   • Auditability: identical inputs always yield identical scores. No
 *     training drift, no hidden state, no randomness on the scoring path.
 *   • Tunability: the weights below ARE the model. Field experience can
 *     re-calibrate them without retraining anything.
 *
 * How to read the model:
 *   score = clamp( Σ contribution(rule) , 0 , 100 )
 * Each fired rule contributes up to its catalogued MAX WEIGHT, scaled by how
 * severe the firm's signal is (e.g. a ₹150 Cr mismatch saturates the mismatch
 * rule; a ₹40 lakh mismatch only partially fills it). Tiering:
 *   High ≥ 70 · Medium 40–69 · Low < 40 · flagged = tier !== 'Low'.
 *
 * revenueAtRisk (₹) is the engine's SINGLE SOURCE OF TRUTH for exposure and
 * is derived from the firm's own under-discharged tax + unverified ITC.
 * Low-tier firms always carry revenueAtRisk = 0.
 * ==================================================================
 */

import type {
  RiskFactor,
  RiskFactorCode,
  RiskTier,
} from '../../../shared/types.js';
import type { RawFirm } from './generate.js';
import { RING_ID } from './generate.js';

/* ------------------------------------------------------------------ *
 * Rule catalogue (code → label → max weight). Mirrors CONTRACT.md §4.
 * These weights ARE the model — tune here.
 * ------------------------------------------------------------------ */

interface RuleSpec {
  code: RiskFactorCode;
  label: string;
  maxWeight: number;
}

export const RULES: Record<RiskFactorCode, RuleSpec> = {
  MISMATCH_1_3B: { code: 'MISMATCH_1_3B', label: 'GSTR-1 vs GSTR-3B mismatch', maxWeight: 22 },
  ITC_NO_UPSTREAM: { code: 'ITC_NO_UPSTREAM', label: 'ITC claimed with no upstream GSTR-1', maxWeight: 25 },
  CIRCULAR: { code: 'CIRCULAR', label: 'Circular linkage detected', maxWeight: 20 },
  NEW_HIGH_TURNOVER: { code: 'NEW_HIGH_TURNOVER', label: 'Registration < 6 months + high turnover', maxWeight: 12 },
  SHARED_CLUSTER: { code: 'SHARED_CLUSTER', label: 'Shared address / PAN cluster', maxWeight: 10 },
  EWAY_NO_RETURN: { code: 'EWAY_NO_RETURN', label: 'E-way bill activity without returns', maxWeight: 8 },
  NONFILER: { code: 'NONFILER', label: 'Non-filer for ≥ 2 periods', maxWeight: 15 },
  TURNOVER_SPIKE: { code: 'TURNOVER_SPIKE', label: 'Sudden turnover spike', maxWeight: 9 },
  DORMANT_ACTIVE: { code: 'DORMANT_ACTIVE', label: 'Dormant-then-active firm', maxWeight: 7 },
};

/* ------------------------------------------------------------------ *
 * Context passed alongside each firm (link / ring topology).
 * ------------------------------------------------------------------ */

export interface RiskContext {
  /** gstin → true when the firm sits in the circular ring. */
  ringIds: Map<string, string>;
  /** gstin → ordered ring members (for narrative/ID). */
  ringMembers: string[];
  /** gstin → count of incoming supply links whose supplier never filed GSTR-1. */
  phantomSupplierCount: Map<string, number>;
  /** gstin → ₹ value of incoming supply from non-filing suppliers. */
  phantomSupplierValue: Map<string, number>;
  /** gstin → count of OTHER firms sharing this firm's principal address. */
  sharedAddressCount: Map<string, number>;
  /** gstin → count of OTHER firms sharing a director with this firm. */
  sharedDirectorCount: Map<string, number>;
}

/* ------------------------------------------------------------------ *
 * The engine result.
 * ------------------------------------------------------------------ */

export interface RiskResult {
  score: number; // 0..100
  tier: RiskTier;
  factors: RiskFactor[]; // full ordered breakdown (desc by contribution)
  revenueAtRisk: number; // ₹ (0 when Low)
  flagged: boolean;
}

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const round = (n: number): number => Math.round(n);

/** Indian-grouped rupee string for human-readable factor details. */
function inr(n: number): string {
  const neg = n < 0;
  let s = Math.round(Math.abs(n)).toString();
  // Indian grouping: last 3 digits, then pairs.
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3;
  return `${neg ? '-' : ''}₹${grouped}`;
}

/** Compact crore string, e.g. "₹150.0 Cr". */
function cr(n: number): string {
  return `₹${(n / 1e7).toFixed(1)} Cr`;
}

/** Sum a numeric field across monthly returns. */
function sum(firm: RawFirm, key: keyof RawFirm['monthly'][number]): number {
  let t = 0;
  for (const m of firm.monthly) t += (m[key] as number) ?? 0;
  return t;
}

function tierFor(score: number): RiskTier {
  if (score >= 70) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
}

/* ------------------------------------------------------------------ *
 * computeRisk — evaluate one firm against the full rule set.
 * ------------------------------------------------------------------ */

export function computeRisk(firm: RawFirm, ctx: RiskContext): RiskResult {
  const factors: RiskFactor[] = [];

  // Aggregate signals over the 12-month window.
  const totalGstr1 = sum(firm, 'gstr1');
  const totalGstr3b = sum(firm, 'gstr3b');
  const totalMismatch = totalGstr1 - totalGstr3b; // ₹ under-discharged (positive => owed)
  const totalItcClaimed = sum(firm, 'itcClaimed');
  const totalItcVerified = sum(firm, 'itcVerified');
  const unverifiedItc = Math.max(0, totalItcClaimed - totalItcVerified);

  // Worst single mismatch month (for firm-specific detail copy).
  let worstMonth = firm.monthly[0];
  for (const m of firm.monthly) {
    if (m.mismatch > worstMonth.mismatch) worstMonth = m;
  }

  // ---- Rule: GSTR-1 vs GSTR-3B mismatch (max +22) -----------------
  // Severity scales with mismatch as a fraction of declared GSTR-1, AND with
  // absolute size (a ₹150 Cr gap is categorically worse than ₹5 lakh).
  if (totalMismatch > 0 && totalGstr1 > 0) {
    const ratio = totalMismatch / totalGstr1; // 0..1
    // A persistent gap is damning on its OWN merits (proportion matters more
    // than raw size): a 40%+ under-discharge saturates the proportional term.
    const ratioFactor = clamp(ratio / 0.4, 0, 1);
    const absFactor = clamp(totalMismatch / 1.2e8, 0, 1); // saturates at ₹12 Cr
    // Only fire meaningfully when the gap is material (>2% of GSTR-1).
    if (ratio > 0.02) {
      const severity = clamp(0.7 * ratioFactor + 0.3 * absFactor, 0.18, 1);
      const contribution = round(RULES.MISMATCH_1_3B.maxWeight * severity);
      if (contribution > 0) {
        factors.push({
          code: 'MISMATCH_1_3B',
          label: RULES.MISMATCH_1_3B.label,
          contribution,
          detail: `Cumulative GSTR-1 of ${cr(totalGstr1)} against GSTR-3B of ${cr(
            totalGstr3b,
          )} — an under-discharge of ${cr(totalMismatch)} (${(ratio * 100).toFixed(
            0,
          )}% of declared liability). Worst month ${worstMonth.label}: gap ${inr(
            worstMonth.mismatch,
          )}.`,
        });
      }
    }
  }

  // ---- Rule: ITC claimed with no upstream GSTR-1 (max +25) --------
  // Two signals combine: (a) unverified ITC as a share of claimed ITC, and
  // (b) supply received from suppliers who never filed GSTR-1 (phantom).
  const phantomCnt = ctx.phantomSupplierCount.get(firm.gstin) ?? 0;
  const phantomVal = ctx.phantomSupplierValue.get(firm.gstin) ?? 0;
  if (totalItcClaimed > 0) {
    const unverifiedRatio = unverifiedItc / totalItcClaimed; // 0..1
    // Proportion-led: 50%+ of claimed ITC being unverifiable saturates the
    // proportional term; absolute size and phantom suppliers add on top.
    const ratioFactor = clamp(unverifiedRatio / 0.5, 0, 1);
    const absFactor = clamp(unverifiedItc / 5e7, 0, 1); // saturates at ₹5 Cr
    if (unverifiedRatio > 0.15 || phantomCnt > 0) {
      const severity = clamp(
        0.6 * ratioFactor + 0.25 * absFactor + (phantomCnt > 0 ? 0.2 : 0),
        0,
        1,
      );
      const contribution = round(RULES.ITC_NO_UPSTREAM.maxWeight * severity);
      if (contribution > 0) {
        const phantomClause =
          phantomCnt > 0
            ? ` ${phantomCnt} upstream supplier(s) (worth ${cr(
                phantomVal,
              )}) have not filed GSTR-1, leaving this ITC without a verifiable source.`
            : '';
        factors.push({
          code: 'ITC_NO_UPSTREAM',
          label: RULES.ITC_NO_UPSTREAM.label,
          contribution,
          detail: `Of ${cr(totalItcClaimed)} ITC claimed, only ${cr(
            totalItcVerified,
          )} matches a filed upstream GSTR-1 — ${cr(unverifiedItc)} (${(
            unverifiedRatio * 100
          ).toFixed(0)}%) is unverified.${phantomClause}`,
        });
      }
    }
  }

  // ---- Rule: Circular linkage detected (max +20) -----------------
  const ringId = ctx.ringIds.get(firm.gstin);
  if (ringId) {
    factors.push({
      code: 'CIRCULAR',
      label: RULES.CIRCULAR.label,
      contribution: RULES.CIRCULAR.maxWeight,
      detail: `Firm is a node in closed circular-trading loop ${ringId} (${ctx.ringMembers.length} shell entities passing fake ITC A→B→…→A). Output tax is recycled within the ring with near-zero net discharge.`,
    });
  }

  // ---- Rule: Registration < 6 months + high turnover (max +12) ----
  const regAgeMonths = monthsSince(firm.registrationDate);
  const isHighTurnover = firm.annualTurnover >= 2e8; // ≥ ₹20 Cr
  if (regAgeMonths < 6 && isHighTurnover) {
    // Younger + bigger = higher contribution.
    const ageFactor = clamp((6 - regAgeMonths) / 6, 0, 1);
    const sizeFactor = clamp(firm.annualTurnover / 6e8, 0, 1);
    const severity = clamp(0.6 * ageFactor + 0.4 * sizeFactor, 0.4, 1);
    const contribution = round(RULES.NEW_HIGH_TURNOVER.maxWeight * severity);
    if (contribution > 0) {
      factors.push({
        code: 'NEW_HIGH_TURNOVER',
        label: RULES.NEW_HIGH_TURNOVER.label,
        contribution,
        detail: `Registered ${formatDate(
          firm.registrationDate,
        )} (${regAgeMonths} month(s) old) yet already reporting annual turnover of ${cr(
          firm.annualTurnover,
        )} — atypical ramp for a genuine new business.`,
      });
    }
  }

  // ---- Rule: Shared address / PAN cluster (max +10) --------------
  const sharedAddr = ctx.sharedAddressCount.get(firm.gstin) ?? 0;
  const sharedDir = ctx.sharedDirectorCount.get(firm.gstin) ?? 0;
  if (sharedAddr > 0 || sharedDir > 0) {
    const clusterSize = Math.max(sharedAddr, sharedDir);
    const severity = clamp(clusterSize / 3, 0.5, 1);
    const contribution = round(RULES.SHARED_CLUSTER.maxWeight * severity);
    if (contribution > 0) {
      const parts: string[] = [];
      if (sharedAddr > 0) parts.push(`${sharedAddr} other firm(s) at the same principal address`);
      if (sharedDir > 0) parts.push(`${sharedDir} other firm(s) sharing a common director`);
      factors.push({
        code: 'SHARED_CLUSTER',
        label: RULES.SHARED_CLUSTER.label,
        contribution,
        detail: `Cluster signal: ${parts.join(
          ' and ',
        )} — a hallmark of shell-entity layering.`,
      });
    }
  }

  // ---- Rule: E-way bill activity without returns (max +8) --------
  const monthsEwayNoReturn = firm.monthly.filter(
    (m) => m.ewayBills >= 5 && m.gstr1 === 0,
  ).length;
  if (monthsEwayNoReturn >= 1) {
    const severity = clamp(monthsEwayNoReturn / 3, 0.55, 1);
    const contribution = round(RULES.EWAY_NO_RETURN.maxWeight * severity);
    const totalEway = sum(firm, 'ewayBills');
    factors.push({
      code: 'EWAY_NO_RETURN',
      label: RULES.EWAY_NO_RETURN.label,
      contribution,
      detail: `Goods movement detected without matching returns in ${monthsEwayNoReturn} month(s): e-way bills were generated (${totalEway} over the window) while GSTR-1 was filed nil.`,
    });
  }

  // ---- Rule: Non-filer for ≥ 2 periods (max +15) -----------------
  const nilMonths = firm.monthly.filter((m) => m.gstr1 === 0 && m.gstr3b === 0).length;
  if (firm.filingStatus === 'Non-filer' || nilMonths >= 2) {
    const severity = clamp(nilMonths / 4, 0.5, 1);
    const contribution = round(RULES.NONFILER.maxWeight * severity);
    factors.push({
      code: 'NONFILER',
      label: RULES.NONFILER.label,
      contribution,
      detail: `Returns missing for ${nilMonths} of the last 12 periods (status: ${firm.filingStatus}). Persistent non-filing breaks the ITC chain for downstream recipients.`,
    });
  }

  // ---- Rule: Sudden turnover spike (max +9) ----------------------
  const spike = detectSpike(firm);
  if (spike) {
    const severity = clamp((spike.ratio - 2) / 3, 0.5, 1);
    const contribution = round(RULES.TURNOVER_SPIKE.maxWeight * severity);
    factors.push({
      code: 'TURNOVER_SPIKE',
      label: RULES.TURNOVER_SPIKE.label,
      contribution,
      detail: `GSTR-1 jumped ${spike.ratio.toFixed(1)}× in ${spike.month} (from a ~${inr(
        spike.baseline,
      )} monthly baseline to ${inr(spike.value)}) with no commensurate change in profile.`,
    });
  }

  // ---- Rule: Dormant-then-active firm (max +7) -------------------
  const dormant = detectDormantActive(firm);
  if (dormant) {
    factors.push({
      code: 'DORMANT_ACTIVE',
      label: RULES.DORMANT_ACTIVE.label,
      contribution: RULES.DORMANT_ACTIVE.maxWeight,
      detail: `Firm was dormant (nil returns) for ${dormant.dormantMonths} consecutive months, then abruptly resumed high-value activity from ${dormant.reactivatedMonth} — a common shelf-company reactivation pattern.`,
    });
  }

  // ---- Aggregate -------------------------------------------------
  const rawScore = factors.reduce((acc, f) => acc + f.contribution, 0);
  const score = clamp(round(rawScore), 0, 100);
  const tier = tierFor(score);
  const flagged = tier !== 'Low';

  // Order factors by contribution (desc) for stable presentation.
  factors.sort((a, b) => b.contribution - a.contribution);

  // ---- revenueAtRisk (SINGLE SOURCE OF TRUTH) --------------------
  // Exposure is the LARGER of two leakage measures, never their sum: this
  // avoids double-counting on pass-through shells where the same fake invoices
  // appear as both an output mismatch AND unverified ITC.
  //   • under-discharged output tax  = max(0, GSTR-1 − GSTR-3B)
  //   • unverified input tax credit  = max(0, ITC claimed − ITC verified)
  // Low-tier firms always carry zero exposure.
  let revenueAtRisk = 0;
  if (flagged) {
    revenueAtRisk = round(Math.max(Math.max(0, totalMismatch), unverifiedItc));
  }

  return { score, tier, factors, revenueAtRisk, flagged };
}

/* ------------------------------------------------------------------ *
 * Signal-detection helpers (pure, deterministic)
 * ------------------------------------------------------------------ */

/** Whole months elapsed from a registration ISO date to the as-of date. */
function monthsSince(isoDate: string): number {
  const reg = new Date(isoDate + 'T00:00:00Z');
  const asOf = new Date('2026-06-07T00:00:00Z');
  let months =
    (asOf.getUTCFullYear() - reg.getUTCFullYear()) * 12 +
    (asOf.getUTCMonth() - reg.getUTCMonth());
  if (asOf.getUTCDate() < reg.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

/** DD MMM YYYY display formatter. */
function formatDate(isoDate: string): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d.getUTCDate()).padStart(2, '0')} ${mon[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

interface SpikeInfo {
  ratio: number;
  month: string;
  value: number;
  baseline: number;
}

/** Detect a sudden GSTR-1 spike (any month ≥ 3× the trailing baseline). */
function detectSpike(firm: RawFirm): SpikeInfo | null {
  const m = firm.monthly;
  let best: SpikeInfo | null = null;
  for (let i = 3; i < m.length; i++) {
    const window = m.slice(Math.max(0, i - 3), i).filter((x) => x.gstr1 > 0);
    if (window.length === 0) continue;
    const baseline = window.reduce((a, b) => a + b.gstr1, 0) / window.length;
    if (baseline <= 0) continue;
    const ratio = m[i].gstr1 / baseline;
    if (ratio >= 3 && (!best || ratio > best.ratio)) {
      best = { ratio, month: m[i].label, value: m[i].gstr1, baseline };
    }
  }
  return best;
}

interface DormantInfo {
  dormantMonths: number;
  reactivatedMonth: string;
}

/** Detect a long dormant stretch (≥4 nil months) followed by reactivation. */
function detectDormantActive(firm: RawFirm): DormantInfo | null {
  const m = firm.monthly;
  let leadingNil = 0;
  for (const x of m) {
    if (x.gstr1 === 0 && x.gstr3b === 0) leadingNil++;
    else break;
  }
  if (leadingNil >= 4 && leadingNil < m.length) {
    return { dormantMonths: leadingNil, reactivatedMonth: m[leadingNil].label };
  }
  return null;
}
