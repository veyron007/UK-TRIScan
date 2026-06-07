/**
 * generate.ts — The seeded synthetic dataset generator.
 * ------------------------------------------------------------------
 * Produces ~220 internal taxpayer records (a SUPERSET of TaxpayerDetail with
 * internal fields the public surface never exposes). Everything is derived
 * from the fixed master seed, so the output is byte-stable across boots
 * (CONTRACT.md §2). The "as-of" date is frozen at 2026-06-07 and the 12-month
 * window runs Jul 2025 … Jun 2026 (oldest → newest).
 *
 * This module ONLY builds raw firms + the link graph. It carries no risk
 * scoring — that is riskEngine.ts's job (single source of truth for scores
 * and revenueAtRisk). store.ts wires the two together.
 *
 * The "wow" fraud patterns from CONTRACT.md §3 are engineered explicitly:
 *   (1) RING-STG-01  — 6-firm closed circular-trading loop
 *   (2) Ganga Electricals — missing-middle fake-invoice (~₹14 Cr)
 *   (3) Shivalik Transformers — top red flag (~₹150 Cr)
 *   (4) 10–15 medium anomalies
 *   (5) ~190 clean firms (with small ordinary supply networks)
 */

import type {
  FilingStatus,
  MonthlyReturn,
  Sector,
  UKLocation,
} from '../../../shared/types.js';
import { makeRng, MASTER_SEED, type Rng } from './rng.js';
import {
  LOCATIONS,
  SECTORS,
  LOCATION_META,
  NAME_PREFIXES,
  SECTOR_WORDS,
  TRADE_SUFFIXES,
  DIRECTOR_NAMES,
  FIRST_NAMES,
  LAST_NAMES,
  EMAIL_DOMAINS,
  bandFor,
} from './catalogs.js';
import { gstinCheckDigit, EXTRA_NAME_PREFIXES, LOCALITY_TOKENS } from './industry.js';

/** The frozen "as-of" date for the whole demo. */
export const AS_OF_DATE = '2026-06-07';

/** The circular-trading ring identifier. */
export const RING_ID = 'RING-STG-01';

/** Shared address used across every member of the ring. */
export const RING_SHARED_ADDRESS =
  'Plot 14, Eldeco SIDCUL, Sitarganj, Udham Singh Nagar, Uttarakhand - 262405';

/** Shared director name across the ring. */
export const RING_SHARED_DIRECTOR = 'Rakesh Kumar Verma';

/* ------------------------------------------------------------------ *
 * Internal record shapes
 * ------------------------------------------------------------------ */

/** A directed link between two firms (a single edge in the fraud network). */
export interface FirmLink {
  fromGstin: string;
  toGstin: string;
  type: 'Supply' | 'Shared Address' | 'Shared Director' | 'Circular';
  /** transaction value in ₹ (0 for shared-attribute links). */
  transactionValue: number;
  suspicious: boolean;
}

/** Tags the generator stamps on a firm so the risk engine knows what to test. */
export interface FirmTags {
  /** Member of the circular-trading ring. */
  ring?: string;
  /** Missing-middle fake-invoice firm (claims ITC from non-filing suppliers). */
  missingMiddle?: boolean;
  /** The single biggest mismatch ("top red flag"). */
  topRedFlag?: boolean;
  /** Phantom supplier feeding the missing-middle firm (never files GSTR-1). */
  phantomSupplier?: boolean;
  /** A deliberately engineered MEDIUM-tier anomaly. */
  medium?:
    | 'TURNOVER_SPIKE'
    | 'MISMATCH'
    | 'DORMANT_ACTIVE'
    | 'EWAY_NO_RETURN'
    | 'NONFILER';
}

/**
 * Internal firm record. A superset of TaxpayerDetail's static fields; the
 * risk-derived fields (score/tier/factors/revenueAtRisk/flagged/linkedEntities/
 * caseNarrative/topFactors) are layered on later by store.ts via the engine.
 */
export interface RawFirm {
  gstin: string;
  legalName: string;
  tradeName: string;
  location: UKLocation;
  sector: Sector;
  filingStatus: FilingStatus;
  registrationDate: string; // ISO date
  panMasked: string;
  address: string;
  directors: string[];
  contactEmail: string;
  annualTurnover: number; // ₹
  turnoverBand: string;
  monthly: MonthlyReturn[]; // 12 months, oldest → newest
  tags: FirmTags;
}

/** Full output of the generator. */
export interface GeneratedData {
  firms: RawFirm[];
  byGstin: Map<string, RawFirm>;
  links: FirmLink[];
  /** Ring member gstins in closed-loop order (A→B→…→A). */
  ringMembers: string[];
}

/* ------------------------------------------------------------------ *
 * Month window helpers (Jul 2025 … Jun 2026)
 * ------------------------------------------------------------------ */

const MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

interface MonthSlot {
  period: string; // YYYY-MM
  label: string; // 'Jul 2025'
}

/** The fixed 12-month window, oldest → newest. */
export const MONTH_WINDOW: readonly MonthSlot[] = (() => {
  const out: MonthSlot[] = [];
  // Start at Jul 2025 (index: year 2025, month 6 zero-based), 12 months.
  let y = 2025;
  let m = 6; // July (0-based)
  for (let i = 0; i < 12; i++) {
    const mm = String(m + 1).padStart(2, '0');
    out.push({ period: `${y}-${mm}`, label: `${MONTH_ABBR[m]} ${y}` });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
})();

/* ------------------------------------------------------------------ *
 * Identity fabricators (GSTIN / PAN / names / addresses)
 * ------------------------------------------------------------------ */

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function randLetters(rng: Rng, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += UPPER[rng.int(0, 25)];
  return s;
}

function randDigits(rng: Rng, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += String(rng.int(0, 9));
  return s;
}

/**
 * Valid-FORMAT synthetic GSTIN (15 chars):
 *   "05" (Uttarakhand) + 5 letters + 4 digits + 1 letter (PAN 10-block)
 *   + 1 entity digit + "Z" + 1 check digit.
 * The 15th character is the REAL GSTN mod-36 check digit, so the GSTIN passes a
 * genuine format+checksum validator — yet the embedded PAN block is fabricated,
 * so it still corresponds to no live registration.
 */
function makeGstin(rng: Rng): string {
  const pan = randLetters(rng, 5) + randDigits(rng, 4) + UPPER[rng.int(0, 25)];
  const entity = String(rng.int(1, 9));
  const first14 = `05${pan}${entity}Z`; // 2 + 10 + 1 + 1 = 14 chars
  return first14 + gstinCheckDigit(first14);
}

/** Derive a masked PAN ("ABCDE****K") from a GSTIN's embedded PAN block. */
function maskedPanFromGstin(gstin: string): string {
  // PAN block occupies chars 2..11 (5 letters + 4 digits + 1 letter).
  const pan = gstin.slice(2, 12);
  return `${pan.slice(0, 5)}****${pan.slice(9, 10)}`;
}

function makeDirectorName(rng: Rng): string {
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
}

function makeAddress(rng: Rng, location: UKLocation): string {
  const meta = LOCATION_META[location];
  const plot = rng.int(1, 480);
  return `Plot ${plot}, ${meta.area}, ${location.replace(' SIDCUL', '').replace(' IIE', '')}, ${meta.district}, Uttarakhand - ${meta.pin}`;
}

function makeEmail(rng: Rng, tradeName: string): string {
  const handle = tradeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 14);
  return `${handle || 'office'}${rng.int(1, 99)}@${rng.pick(EMAIL_DOMAINS)}`;
}

/** Full prefix pool (base + extra atoms) for a large, distinct name space. */
const ALL_PREFIXES: readonly string[] = [...NAME_PREFIXES, ...EXTRA_NAME_PREFIXES];

/**
 * Build a UNIQUE legal/trade name for a firm. Draws from a large prefix pool and
 * optionally injects a real Uttarakhand locality token (e.g. "Tarai", "Doon"),
 * retrying until the trade name has not been used before, so no two firms in the
 * register ever share a trade name. Falls back to a numeric suffix in the
 * (vanishingly unlikely) event the space is exhausted.
 */
function makeTradeName(
  rng: Rng,
  sector: Sector,
  used: Set<string>,
): { legalName: string; tradeName: string } {
  const buildName = (withLocality: boolean): string => {
    const prefix = rng.pick(ALL_PREFIXES);
    const word = rng.pick(SECTOR_WORDS[sector]);
    const loc = withLocality ? `${rng.pick(LOCALITY_TOKENS)} ` : '';
    return `${prefix} ${loc}${word}`.replace(/\s+/g, ' ').trim();
  };

  let tradeName = '';
  for (let attempt = 0; attempt < 240; attempt++) {
    tradeName = buildName(attempt > 6 || rng.bool(0.4));
    if (!used.has(tradeName.toLowerCase())) break;
  }
  // Guaranteed-unique fallback.
  if (used.has(tradeName.toLowerCase())) {
    let n = 2;
    while (used.has(`${tradeName} ${n}`.toLowerCase())) n++;
    tradeName = `${tradeName} ${n}`;
  }
  used.add(tradeName.toLowerCase());
  const suffix = rng.pick(TRADE_SUFFIXES);
  const legalName = `${tradeName} ${suffix}`;
  return { legalName, tradeName };
}

/* ------------------------------------------------------------------ *
 * Registration-date helpers
 * ------------------------------------------------------------------ */

/** Build an ISO date string from y/m/d. */
function isoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** A "mature" registration date — between 2017 (GST rollout) and mid-2023. */
function matureRegDate(rng: Rng): string {
  const y = rng.int(2017, 2023);
  const m = rng.int(1, 12);
  const d = rng.int(1, 28);
  return isoDate(y, m, d);
}

/** A "recent" registration date — after 2025-12-15 (< 6 months as of as-of). */
function recentRegDate(rng: Rng): string {
  // Window: 2025-12-16 .. 2026-04-30.
  const choices: Array<[number, number]> = [
    [2025, 12],
    [2026, 1],
    [2026, 2],
    [2026, 3],
    [2026, 4],
  ];
  const [y, m] = rng.pick(choices);
  const d = y === 2025 ? rng.int(16, 31) : rng.int(1, 28);
  return isoDate(y, m, d);
}

/* ------------------------------------------------------------------ *
 * Monthly-returns builders
 * ------------------------------------------------------------------ */

function emptyMonth(slot: MonthSlot): MonthlyReturn {
  return {
    period: slot.period,
    label: slot.label,
    gstr1: 0,
    gstr3b: 0,
    itcClaimed: 0,
    itcVerified: 0,
    ewayBills: 0,
    mismatch: 0,
  };
}

/** Round to whole rupees. */
const r = (n: number): number => Math.round(n);

/**
 * Build 12 clean monthly returns for an ordinary compliant firm:
 * GSTR-1 ≈ GSTR-3B (tiny noise), ITC mostly verified, regular e-way bills.
 * Monthly tax scales off annual turnover (assume ~6% effective GST liability).
 */
function buildCleanMonths(rng: Rng, annualTurnover: number): MonthlyReturn[] {
  const monthlyLiability = (annualTurnover * 0.06) / 12;
  return MONTH_WINDOW.map((slot) => {
    const season = 0.82 + rng.nextFloat() * 0.4; // 0.82..1.22 seasonal swing
    const gstr1 = r(monthlyLiability * season);
    // Compliant: 3B discharges within a couple of % of GSTR-1.
    const gstr3b = r(gstr1 * (0.985 + rng.nextFloat() * 0.025));
    const itcClaimed = r(gstr1 * (0.55 + rng.nextFloat() * 0.2));
    const itcVerified = r(itcClaimed * (0.94 + rng.nextFloat() * 0.06));
    const ewayBills = rng.int(8, 60);
    return {
      period: slot.period,
      label: slot.label,
      gstr1,
      gstr3b,
      itcClaimed,
      itcVerified,
      ewayBills,
      mismatch: gstr1 - gstr3b,
    };
  });
}

/* ------------------------------------------------------------------ *
 * The generator
 * ------------------------------------------------------------------ */

export function generate(): GeneratedData {
  const rng = makeRng(MASTER_SEED);
  const firms: RawFirm[] = [];
  const byGstin = new Map<string, RawFirm>();
  const links: FirmLink[] = [];
  const usedGstins = new Set<string>();
  /** Every trade name handed out so far (lower-cased) — guarantees uniqueness. */
  const usedNames = new Set<string>();

  /** Unique GSTIN factory. */
  const uniqueGstin = (): string => {
    let g = makeGstin(rng);
    while (usedGstins.has(g)) g = makeGstin(rng);
    usedGstins.add(g);
    return g;
  };

  const register = (f: RawFirm): RawFirm => {
    firms.push(f);
    byGstin.set(f.gstin, f);
    usedNames.add(f.tradeName.toLowerCase()); // reserve hardcoded names too
    return f;
  };

  // =================================================================
  // PATTERN 3 — Top red flag: Shivalik Power & Transformers Pvt Ltd
  // Established Sitarganj heavy-electrical maker; the single biggest
  // GSTR-1 vs 3B mismatch + unverified ITC → ~₹150 Cr exposure.
  // =================================================================
  const shivalik: RawFirm = (() => {
    const gstin = uniqueGstin();
    const annualTurnover = 1.25e10; // ~₹1,250 Cr — very high turnover
    // We want cumulative mismatch ≈ ₹150 Cr (1.5e9). GSTR-1 must be large
    // enough to absorb it (mismatch = gstr1 - gstr3b can't exceed gstr1).
    // Escalating evasion: later months carry the gap AND show a turnover spike;
    // the final two months are non-filed (returns go dark once the gap peaks).
    const targetMismatch = 1.5e9; // ₹150 Cr
    const targetUnverified = 1.45e9; // ₹145 Cr ITC with no verifiable upstream
    // The 150 Cr gap is concentrated in the escalation window (months 5–7) which
    // also shows an explosive turnover spike off the quiet months 0–4; months
    // 8–11 are then non-filed (a 4-month dark tail) so the totals stay on target.
    const NIL_FROM = 8; // first non-filed month index (4-month dark tail)
    const weights = MONTH_WINDOW.map((_, i) => {
      if (i < 5) return 0.12;
      if (i >= NIL_FROM) return 0; // non-filed tail carries no mismatch
      return 1.0 + (i - 5) * 0.6;
    });
    const wsum = weights.reduce((a, b) => a + b, 0);
    const monthly: MonthlyReturn[] = MONTH_WINDOW.map((slot, i) => {
      // Quiet for 5 months, then an explosive turnover spike (~8×) in months 5–7.
      const ramp = i < 5 ? 0.5 : 4.0 + (i - 5) * 0.8;
      const base = (annualTurnover * 0.08) / 12; // ~8% liability on a heavy-electrical base
      const gstr1Raw = r(base * ramp * (0.95 + rng.nextFloat() * 0.2));
      const monthMismatch = r((targetMismatch * weights[i]) / wsum);
      const gstr3b = i >= NIL_FROM ? 0 : Math.max(0, gstr1Raw - monthMismatch);
      const unverifiedSlice = r((targetUnverified * weights[i]) / wsum);
      const verifiedPart = r(gstr1Raw * (0.18 + rng.nextFloat() * 0.06));
      const itcClaimed = i >= NIL_FROM ? 0 : verifiedPart + unverifiedSlice;
      const itcVerified = i >= NIL_FROM ? 0 : verifiedPart;
      const ewayBills = rng.int(160, 320); // heavy goods movement throughout (incl. dark tail)
      const gstr1 = i >= NIL_FROM ? 0 : gstr1Raw;
      return {
        period: slot.period,
        label: slot.label,
        gstr1,
        gstr3b,
        itcClaimed,
        itcVerified,
        ewayBills,
        mismatch: gstr1 - gstr3b,
      };
    });
    return register({
      gstin,
      legalName: 'Shivalik Power & Transformers Pvt Ltd',
      tradeName: 'Shivalik Transformers',
      location: 'Sitarganj',
      sector: 'Electronics',
      filingStatus: 'Irregular',
      registrationDate: '2018-08-21',
      panMasked: maskedPanFromGstin(gstin),
      address: `Plot 7, Eldeco SIDCUL Industrial Park, Sitarganj, Udham Singh Nagar, Uttarakhand - 262405`,
      directors: ['Inder Mohan Saxena', 'Praveen Kumar Aggarwal'],
      contactEmail: 'accounts@shivaliktransformers.co.in',
      annualTurnover,
      turnoverBand: bandFor(annualTurnover).label,
      monthly,
      tags: { topRedFlag: true },
    });
  })();

  // A sister concern sharing Shivalik's director (cluster signal for the top
  // red flag) — a clean-ish associated company so the cluster reads credibly.
  const shivalikSister: RawFirm = (() => {
    const gstin = uniqueGstin();
    const annualTurnover = 4.2e8;
    return register({
      gstin,
      legalName: 'Shivalik Switchgear & Controls Pvt Ltd',
      tradeName: 'Shivalik Switchgear',
      location: 'Sitarganj',
      sector: 'Electronics',
      filingStatus: 'Irregular',
      registrationDate: '2019-11-04',
      panMasked: maskedPanFromGstin(gstin),
      address: 'Plot 7, Eldeco SIDCUL Industrial Park, Sitarganj, Udham Singh Nagar, Uttarakhand - 262405',
      directors: ['Inder Mohan Saxena', 'Sangeeta Saxena'],
      contactEmail: 'office@shivalikswitchgear.in',
      annualTurnover,
      turnoverBand: bandFor(annualTurnover).label,
      monthly: buildCleanMonths(rng, annualTurnover),
      tags: {},
    });
  })();
  // A supply edge between the two Shivalik concerns.
  links.push({
    fromGstin: shivalikSister.gstin,
    toGstin: shivalik.gstin,
    type: 'Supply',
    transactionValue: rng.money(2e7, 5e7, 1e5),
    suspicious: false,
  });
  links.push({
    fromGstin: shivalik.gstin,
    toGstin: shivalikSister.gstin,
    type: 'Shared Director',
    transactionValue: 0,
    suspicious: true,
  });

  // Two non-filing (phantom) suppliers feeding Shivalik — the source of its
  // unverified ITC. These never file GSTR-1, so Shivalik's credit has no upstream.
  for (const nm of ['Terai Steel & Laminations', 'Kichha Copper Works']) {
    const pg = uniqueGstin();
    register({
      gstin: pg,
      legalName: `${nm} Pvt Ltd`,
      tradeName: nm,
      location: 'Sitarganj',
      sector: 'Trading',
      filingStatus: 'Non-filer',
      registrationDate: recentRegDate(rng),
      panMasked: maskedPanFromGstin(pg),
      // Co-located with Shivalik at Plot 7 (shared-address cluster signal).
      address: 'Plot 7, Eldeco SIDCUL Industrial Park, Sitarganj, Udham Singh Nagar, Uttarakhand - 262405',
      directors: [makeDirectorName(rng)],
      contactEmail: makeEmail(rng, nm),
      annualTurnover: rng.money(1.2e8, 3e8, 1e5),
      turnoverBand: bandFor(rng.money(1.2e8, 3e8, 1e5)).label,
      monthly: MONTH_WINDOW.map((slot) => ({
        period: slot.period,
        label: slot.label,
        gstr1: 0,
        gstr3b: 0,
        itcClaimed: 0,
        itcVerified: 0,
        ewayBills: rng.bool(0.5) ? rng.int(4, 20) : 0,
        mismatch: 0,
      })),
      tags: { phantomSupplier: true },
    });
    links.push({
      fromGstin: pg,
      toGstin: shivalik.gstin,
      type: 'Supply',
      transactionValue: rng.money(3e7, 7e7, 1e5),
      suspicious: true,
    });
  }

  // =================================================================
  // PATTERN 2 — Missing-middle: Ganga Electricals & Components
  // Haridwar SIDCUL electronics firm claiming large ITC from suppliers
  // who NEVER filed GSTR-1 → ~₹14 Cr exposure (revenueAtRisk ≈ 14e7).
  // =================================================================
  // A director deliberately shared with one phantom supplier (cluster signal).
  const GANGA_SHARED_DIRECTOR = 'Anil Kumar Saini';
  const ganga: RawFirm = (() => {
    const gstin = uniqueGstin();
    const annualTurnover = 1.9e9; // ~₹190 Cr
    const targetUnverified = 1.4e8; // ₹14 Cr of ITC with no upstream (the headline)
    // Dormant for the first 4 months, then abruptly active (shelf reactivation),
    // with a turnover spike on reactivation and a small persistent GSTR-1>>3B gap.
    // The 14 Cr unverified ITC is concentrated in the active window.
    const activeWeights = MONTH_WINDOW.map((_, i) => (i < 4 ? 0 : 0.6 + (i - 4) * 0.18));
    const wsum = activeWeights.reduce((a, b) => a + b, 0);
    const monthly: MonthlyReturn[] = MONTH_WINDOW.map((slot, i) => {
      if (i < 4) {
        // Dormant period — nil returns but a few e-way bills (goods without returns).
        return {
          period: slot.period,
          label: slot.label,
          gstr1: 0,
          gstr3b: 0,
          itcClaimed: 0,
          itcVerified: 0,
          ewayBills: rng.int(6, 18),
          mismatch: 0,
        };
      }
      const spike = i === 4 ? 3.4 : 1.0 + (i - 4) * 0.12; // sharp reactivation spike
      const base = (annualTurnover * 0.06) / 12;
      const gstr1 = r(base * spike * (0.95 + rng.nextFloat() * 0.2));
      // Persistent under-discharge. The aggregate gap stays BELOW the ₹14 Cr of
      // unverified ITC, so exposure = max(mismatch, unverified) remains ~₹14 Cr.
      const gstr3b = r(gstr1 * (0.66 + rng.nextFloat() * 0.06));
      const unverifiedSlice = r((targetUnverified * activeWeights[i]) / wsum);
      const verifiedPart = r(gstr1 * (0.28 + rng.nextFloat() * 0.08));
      const itcClaimed = verifiedPart + unverifiedSlice;
      const itcVerified = verifiedPart; // phantom-supplier ITC never matches upstream
      return {
        period: slot.period,
        label: slot.label,
        gstr1,
        gstr3b,
        itcClaimed,
        itcVerified,
        ewayBills: rng.int(60, 130),
        mismatch: gstr1 - gstr3b,
      };
    });
    return register({
      gstin,
      legalName: 'Ganga Electricals & Components Pvt Ltd',
      tradeName: 'Ganga Electricals',
      location: 'Haridwar SIDCUL',
      sector: 'Electronics',
      filingStatus: 'Irregular',
      registrationDate: '2020-02-11',
      panMasked: maskedPanFromGstin(gstin),
      address: `Plot 132, SIDCUL Integrated Industrial Estate, Bahadrabad, Haridwar, Uttarakhand - 249403`,
      directors: [GANGA_SHARED_DIRECTOR, 'Rachna Saini'],
      contactEmail: 'info@gangaelectricals.in',
      annualTurnover,
      turnoverBand: bandFor(annualTurnover).label,
      monthly,
      tags: { missingMiddle: true },
    });
  })();

  // 3–4 phantom suppliers feeding Ganga — they never file GSTR-1 (Non-filer).
  const phantomNames = [
    'Roorkee Cable Syndicate',
    'Jwalapur Components Trading',
    'Bahadrabad Wire & Cable Co',
    'Shyampur Electro Supplies',
  ];
  const phantomSuppliers: RawFirm[] = phantomNames.map((nm, idx) => {
    const gstin = uniqueGstin();
    const location = rng.pick<UKLocation>(['Haridwar SIDCUL', 'Roorkee', 'Rishikesh']);
    const annualTurnover = rng.money(8e7, 2.2e8, 1e5);
    // Non-filer: GSTR-1 zero throughout, no verified ITC, sporadic e-way bills.
    const monthly: MonthlyReturn[] = MONTH_WINDOW.map((slot) => ({
      period: slot.period,
      label: slot.label,
      gstr1: 0,
      gstr3b: 0,
      itcClaimed: 0,
      itcVerified: 0,
      ewayBills: rng.bool(0.4) ? rng.int(2, 14) : 0,
      mismatch: 0,
    }));
    return register({
      gstin,
      legalName: `${nm} Pvt Ltd`,
      tradeName: nm,
      location,
      sector: 'Trading',
      filingStatus: 'Non-filer',
      registrationDate: recentRegDate(rng),
      panMasked: maskedPanFromGstin(gstin),
      address: makeAddress(rng, location),
      // First two phantoms share a director with Ganga (cluster signal).
      directors: idx < 2 ? [GANGA_SHARED_DIRECTOR] : [makeDirectorName(rng)],
      contactEmail: makeEmail(rng, nm),
      annualTurnover,
      turnoverBand: bandFor(annualTurnover).label,
      monthly,
      tags: { phantomSupplier: true },
    });
  });

  // Phantom-supplier → Ganga supply links (suspicious: upstream never filed).
  for (const ps of phantomSuppliers) {
    links.push({
      fromGstin: ps.gstin,
      toGstin: ganga.gstin,
      type: 'Supply',
      transactionValue: rng.money(2.5e7, 5e7, 1e5),
      suspicious: true,
    });
  }

  // =================================================================
  // PATTERN 1 — RING-STG-01: 6 shell firms in a closed loop A→B→…→F→A
  // Recent registration, Trading, near-zero net tax, GSTR-1 >> 3B,
  // SHARED address + SHARED director across the ring.
  // =================================================================
  const ringFirmDefs: Array<{ legal: string; trade: string; loc: UKLocation }> = [
    { legal: 'Tarai Traders Pvt Ltd', trade: 'Tarai Traders', loc: 'Sitarganj' },
    { legal: 'Nainital Commodities Pvt Ltd', trade: 'Nainital Commodities', loc: 'Kashipur' },
    { legal: 'Sharda Enterprises Pvt Ltd', trade: 'Sharda Enterprises', loc: 'Sitarganj' },
    { legal: 'Gola Mercantile Pvt Ltd', trade: 'Gola Mercantile', loc: 'Sitarganj' },
    { legal: 'Bhakra Trading Co Pvt Ltd', trade: 'Bhakra Trading Co', loc: 'Kashipur' },
    { legal: 'Kichha Distributors Pvt Ltd', trade: 'Kichha Distributors', loc: 'Sitarganj' },
  ];

  const ringMembers: string[] = [];
  const ringFirms: RawFirm[] = ringFirmDefs.map((def) => {
    const gstin = uniqueGstin();
    ringMembers.push(gstin);
    // Each shell carries ~₹3–8 Cr exposure. The exposure measure (engine) is
    // max(under-discharge, unverified ITC); to land it in band we keep the
    // shell's total declared GSTR-1 small (these are thin pass-through shells).
    const annualTurnover = rng.money(2.2e8, 6e8, 1e6); // paper turnover
    const targetExposure = rng.money(3e7, 8e7, 5e5); // ₹3–8 Cr
    // Active across the whole window (the shells file low GSTR-1 every month so
    // they do NOT trip the non-filer / dormant rules — their fingerprint is the
    // circular linkage + shared cluster + unverified pass-through ITC, not gaps).
    const monthly: MonthlyReturn[] = MONTH_WINDOW.map((slot) => {
      // Declared GSTR-1 sums (across the year) to ~targetExposure; 3B near-zero
      // (no real tax discharged); ITC ≈ output and unverified.
      const gstr1 = r((targetExposure / 12) * (0.85 + rng.nextFloat() * 0.3));
      const gstr3b = r(gstr1 * (0.02 + rng.nextFloat() * 0.04)); // near-zero net tax
      const itcClaimed = r(gstr1 * (0.94 + rng.nextFloat() * 0.05)); // pass-through ITC
      const itcVerified = r(itcClaimed * (0.02 + rng.nextFloat() * 0.04)); // unmatched
      return {
        period: slot.period,
        label: slot.label,
        gstr1,
        gstr3b,
        itcClaimed,
        itcVerified,
        ewayBills: rng.int(8, 35),
        mismatch: gstr1 - gstr3b,
      };
    });
    return register({
      gstin,
      legalName: def.legal,
      tradeName: def.trade,
      location: def.loc,
      sector: 'Trading',
      filingStatus: 'Irregular',
      registrationDate: recentRegDate(rng),
      panMasked: maskedPanFromGstin(gstin),
      address: RING_SHARED_ADDRESS,
      directors: [RING_SHARED_DIRECTOR],
      contactEmail: makeEmail(rng, def.trade),
      annualTurnover,
      turnoverBand: bandFor(annualTurnover).label,
      monthly,
      tags: { ring: RING_ID },
    });
  });

  // Closed-loop Circular edges A→B→C→D→E→F→A (all suspicious).
  for (let i = 0; i < ringFirms.length; i++) {
    const from = ringFirms[i];
    const to = ringFirms[(i + 1) % ringFirms.length];
    links.push({
      fromGstin: from.gstin,
      toGstin: to.gstin,
      type: 'Circular',
      transactionValue: rng.money(2.8e7, 6.5e7, 1e5),
      suspicious: true,
    });
  }
  // Shared-address + shared-director edges between consecutive ring members
  // (so the cluster reads as a tight pod in the graph).
  for (let i = 0; i < ringFirms.length; i++) {
    const from = ringFirms[i];
    const to = ringFirms[(i + 1) % ringFirms.length];
    links.push({
      fromGstin: from.gstin,
      toGstin: to.gstin,
      type: 'Shared Address',
      transactionValue: 0,
      suspicious: true,
    });
  }

  // =================================================================
  // PATTERN 4 — engineered anomalies spread across sectors/locations.
  // We mint two intensities:
  //   • "strong" anomalies stack 2–3 signals → land in HIGH (≥70)
  //   • "single" anomalies carry one signal  → land in MEDIUM (40–69)
  // Each anomaly's monthly returns are shaped by the signal set it carries.
  // =================================================================
  type Signal = NonNullable<FirmTags['medium']>;

  /** Apply one signal's shaping to a single month's base figures. */
  interface MonthFigs {
    gstr1: number;
    gstr3b: number;
    itcClaimed: number;
    itcVerified: number;
    ewayBills: number;
  }

  const makeAnomaly = (
    signals: Signal[],
    intensity: 'strong' | 'single',
    sharedAddr?: string,
  ): RawFirm => {
    const gstin = uniqueGstin();
    const sector = rng.pick(SECTORS);
    const location = rng.pick(LOCATIONS);
    const { legalName, tradeName } = makeTradeName(rng, sector, usedNames);
    // Strong anomalies skew much larger so the absolute-rupee rules (MISMATCH /
    // ITC) bite hard enough to push the firm into the HIGH tier.
    const annualTurnover =
      intensity === 'strong' ? rng.money(4e8, 1.1e9, 1e6) : rng.money(1.5e8, 6e8, 1e6);
    const base = (annualTurnover * 0.08) / 12;
    let filingStatus: FilingStatus = 'Irregular';
    // Strong anomalies are established firms (no NEW_HIGH_TURNOVER) so their
    // ceiling stays below the marquee "top red flag"; their HIGH score comes
    // from the mismatch + unverified ITC + cluster + behavioural signals.
    const recentReg = false;

    const monthly: MonthlyReturn[] = MONTH_WINDOW.map((slot, i): MonthlyReturn => {
      const f: MonthFigs = {
        gstr1: r(base * (0.9 + rng.nextFloat() * 0.25)),
        gstr3b: 0,
        itcClaimed: 0,
        itcVerified: 0,
        ewayBills: rng.int(10, 45),
      };
      const heavy = intensity === 'strong';
      // Strong anomalies under-discharge across the board (a baseline GSTR-1>>3B
      // gap) so the high-weight MISMATCH rule bites regardless of which other
      // signal they carry; single anomalies discharge normally by default.
      // Heavy firms barely discharge; single anomalies carry a moderate
      // persistent gap so they reliably land in the MEDIUM band.
      f.gstr3b = heavy
        ? r(f.gstr1 * (0.6 + rng.nextFloat() * 0.08))
        : r(f.gstr1 * (0.63 + rng.nextFloat() * 0.06));
      f.itcClaimed = r(f.gstr1 * (0.55 + rng.nextFloat() * 0.2));
      f.itcVerified = r(f.itcClaimed * (0.9 + rng.nextFloat() * 0.08));

      // Strong anomalies also carry a slice of unverified ITC (fake-invoice
      // fingerprint) so the high-weight ITC rule contributes meaningfully.
      // Unverified-ITC slice: large for strong firms, modest for single ones.
      const itcMult = heavy ? 1.3 + rng.nextFloat() * 0.6 : 0.95 + rng.nextFloat() * 0.45;
      f.itcClaimed += r(f.gstr1 * itcMult); // itcVerified unchanged → all unverified
      for (const sig of signals) {
        switch (sig) {
          case 'TURNOVER_SPIKE':
            if (i >= 9) {
              f.gstr1 = r(f.gstr1 * (heavy ? 4.5 + rng.nextFloat() * 2 : 3.2 + rng.nextFloat() * 1.2));
              f.gstr3b = r(f.gstr1 * (0.8 + rng.nextFloat() * 0.06));
              f.itcClaimed = r(f.gstr1 * 0.6);
              f.itcVerified = r(f.itcClaimed * 0.85);
              f.ewayBills = rng.int(90, 180);
            }
            break;
          case 'MISMATCH':
            // Persistent GSTR-1 >> 3B under-payment (heavy firms barely discharge).
            f.gstr3b = r(f.gstr1 * (heavy ? 0.32 + rng.nextFloat() * 0.06 : 0.62 + rng.nextFloat() * 0.08));
            break;
          case 'DORMANT_ACTIVE':
            if (i < 7) {
              f.gstr1 = 0;
              f.gstr3b = 0;
              f.itcClaimed = 0;
              f.itcVerified = 0;
              f.ewayBills = heavy && rng.bool(0.4) ? rng.int(4, 16) : 0;
            } else {
              f.gstr1 = r(base * (heavy ? 3.0 + rng.nextFloat() * 1.5 : 2.2 + rng.nextFloat() * 1.0));
              f.gstr3b = r(f.gstr1 * (heavy ? 0.5 + rng.nextFloat() * 0.08 : 0.8 + rng.nextFloat() * 0.06));
              f.ewayBills = rng.int(40, 120);
            }
            break;
          case 'EWAY_NO_RETURN':
            f.ewayBills = rng.int(80, 190);
            // Nil-return in just two months (so the firm still declares — and
            // over-claims ITC — in the rest, preserving the MISMATCH/ITC signals).
            if (i === 1 || i === 4) {
              f.gstr1 = 0; // goods moved, no return filed
              f.gstr3b = 0;
              f.itcClaimed = 0;
              f.itcVerified = 0;
            }
            break;
          case 'NONFILER':
            filingStatus = 'Non-filer';
            if (i >= 10) {
              f.gstr1 = 0;
              f.gstr3b = 0;
              f.itcClaimed = 0;
              f.itcVerified = 0;
              f.ewayBills = rng.bool(0.4) ? rng.int(2, 12) : 0;
            }
            break;
        }
      }
      return {
        period: slot.period,
        label: slot.label,
        gstr1: f.gstr1,
        gstr3b: f.gstr3b,
        itcClaimed: f.itcClaimed,
        itcVerified: f.itcVerified,
        ewayBills: f.ewayBills,
        mismatch: f.gstr1 - f.gstr3b,
      };
    });

    return register({
      gstin,
      legalName,
      tradeName,
      location,
      sector,
      filingStatus,
      registrationDate: recentReg ? recentRegDate(rng) : matureRegDate(rng),
      panMasked: maskedPanFromGstin(gstin),
      address: sharedAddr ?? makeAddress(rng, location),
      // Fabricated directors from the large first×last space → no spurious
      // cross-firm "shared director" clusters for ordinary anomalies.
      directors: Array.from({ length: rng.int(1, 2) }, () => makeDirectorName(rng)),
      contactEmail: makeEmail(rng, tradeName),
      annualTurnover,
      turnoverBand: bandFor(annualTurnover).label,
      monthly,
      tags: { medium: signals[0] },
    });
  };

  // A small shared pool of non-filing phantom suppliers that feed the strong
  // anomalies (each strong firm draws fake ITC from one) — this both completes
  // the fraud story and lifts the ITC rule into its top band for those firms.
  const anomalyPhantoms: RawFirm[] = ['Bhabar Trading House', 'Tanakpur Metal Mart', 'Khatima Supply Lines'].map(
    (nm) => {
      const pg = uniqueGstin();
      const loc: UKLocation = rng.pick(LOCATIONS);
      const turnover = rng.money(9e7, 2.4e8, 1e5);
      return register({
        gstin: pg,
        legalName: `${nm} Pvt Ltd`,
        tradeName: nm,
        location: loc,
        sector: 'Trading',
        filingStatus: 'Non-filer',
        registrationDate: recentRegDate(rng),
        panMasked: maskedPanFromGstin(pg),
        address: makeAddress(rng, loc),
        directors: [makeDirectorName(rng)],
        contactEmail: makeEmail(rng, nm),
        annualTurnover: turnover,
        turnoverBand: bandFor(turnover).label,
        monthly: MONTH_WINDOW.map((slot) => ({
          period: slot.period,
          label: slot.label,
          gstr1: 0,
          gstr3b: 0,
          itcClaimed: 0,
          itcVerified: 0,
          ewayBills: rng.bool(0.45) ? rng.int(3, 16) : 0,
          mismatch: 0,
        })),
        tags: { phantomSupplier: true },
      });
    },
  );

  // ~14 STRONG anomalies (every one anchored by a persistent GSTR-1>>3B gap so
  // the high-weight MISMATCH rule fires) → HIGH tier.
  // Every strong combo is anchored by MISMATCH + TURNOVER_SPIKE (neither of
  // which zeroes out months), plus a varying third behavioural signal.
  const strongCombos: Signal[][] = Array.from({ length: 12 }, () => [
    'MISMATCH',
    'TURNOVER_SPIKE',
    'EWAY_NO_RETURN',
  ] as Signal[]);
  // Cluster addresses: strong anomalies are grouped in pairs at a handful of
  // shared premises (a realistic shell-clustering signal that the SHARED_CLUSTER
  // rule picks up). Each address hosts two firms.
  const clusterAddrs = [
    'Khasra No. 212, Kichha Road Industrial Belt, Rudrapur, Udham Singh Nagar, Uttarakhand - 263153',
    'Shed No. 4, Bazpur Road Industrial Area, Kashipur, Udham Singh Nagar, Uttarakhand - 244713',
    'Plot 88, Mahua Khera Ganj, Kashipur, Udham Singh Nagar, Uttarakhand - 244713',
    'Unit 21, Gadarpur Road Industrial Cluster, Rudrapur, Udham Singh Nagar, Uttarakhand - 263153',
    'Khasra No. 47, Nadehi Industrial Pocket, Sitarganj, Udham Singh Nagar, Uttarakhand - 262405',
    'Shed No. 12, Doraha Industrial Lane, Kashipur, Udham Singh Nagar, Uttarakhand - 244713',
    'Plot 305, Transport Nagar Extension, Haldwani, Nainital, Uttarakhand - 263139',
    'Unit 9, Gaulapar Industrial Patch, Haldwani, Nainital, Uttarakhand - 263139',
    'Khasra No. 130, Bhagwanpur Belt, Roorkee, Haridwar, Uttarakhand - 247667',
  ];
  const strongFirms: RawFirm[] = strongCombos.map((combo, i) =>
    makeAnomaly(combo, 'strong', clusterAddrs[Math.floor(i / 4) % clusterAddrs.length]),
  );
  // Link each strong anomaly to a phantom supplier (round-robin) — suspicious
  // upstream supply that has never filed GSTR-1.
  strongFirms.forEach((f, i) => {
    const ps = anomalyPhantoms[i % anomalyPhantoms.length];
    links.push({
      fromGstin: ps.gstin,
      toGstin: f.gstin,
      type: 'Supply',
      transactionValue: rng.money(1.5e7, 4.5e7, 1e5),
      suspicious: true,
    });
  });

  // ~13 SINGLE-signal anomalies → MEDIUM tier.
  // Single-signal anomalies keep their baseline gap visible (MISMATCH /
  // TURNOVER_SPIKE / EWAY preserve the monthly figures); a couple of
  // DORMANT / NONFILER cases add behavioural variety to the worklist.
  const singleSignals: Signal[] = [
    'MISMATCH',
    'MISMATCH',
    'TURNOVER_SPIKE',
    'EWAY_NO_RETURN',
    'MISMATCH',
    'TURNOVER_SPIKE',
    'MISMATCH',
    'EWAY_NO_RETURN',
    'TURNOVER_SPIKE',
    'MISMATCH',
    'TURNOVER_SPIKE',
    'EWAY_NO_RETURN',
    'MISMATCH',
    'DORMANT_ACTIVE',
    'NONFILER',
    'MISMATCH',
    'MISMATCH',
    'TURNOVER_SPIKE',
  ];
  // Single anomalies are also grouped in pairs at shared premises (a milder
  // cluster signal) which nudges them into the MEDIUM band.
  const singleClusterAddrs = [
    'Plot 56, Eldeco SIDCUL Park, Sitarganj, Udham Singh Nagar, Uttarakhand - 262405',
    'Shed No. 30, Bahadrabad Industrial Estate, Haridwar, Uttarakhand - 249403',
    'Khasra No. 90, Bhagwanpur, Roorkee, Haridwar, Uttarakhand - 247667',
    'Unit 14, Selaqui Industrial Area, Dehradun, Uttarakhand - 248197',
    'Plot 19, Sigaddi Industrial Area, Kotdwar, Pauri Garhwal, Uttarakhand - 246149',
    'Shed No. 7, Phase II SIDCUL, Rudrapur, Udham Singh Nagar, Uttarakhand - 263153',
    'Khasra No. 41, Mahua Khera Ganj, Kashipur, Udham Singh Nagar, Uttarakhand - 244713',
    'Unit 5, Gaulapar Patch, Haldwani, Nainital, Uttarakhand - 263139',
  ];
  singleSignals.forEach((sig, i) =>
    void makeAnomaly([sig], 'single', singleClusterAddrs[Math.floor(i / 2) % singleClusterAddrs.length]),
  );

  // =================================================================
  // PATTERN 5 — Remaining CLEAN / low-risk firms (~190).
  // GSTR-1 ≈ 3B, ITC mostly verified, regular filers.
  // =================================================================
  const TARGET_TOTAL = 220;
  const cleanCount = TARGET_TOTAL - firms.length;
  const cleanFirms: RawFirm[] = [];
  for (let i = 0; i < cleanCount; i++) {
    const gstin = uniqueGstin();
    const sector = rng.pick(SECTORS);
    const location = rng.pick(LOCATIONS);
    const { legalName, tradeName } = makeTradeName(rng, sector, usedNames);
    // Most clean firms are regular filers; a few irregular but still low-risk.
    const filingStatus: FilingStatus = rng.weighted(
      ['Regular', 'Irregular'] as FilingStatus[],
      [0.9, 0.1],
    );
    const annualTurnover = rng.money(2e7, 1.2e9, 1e5);
    const monthly = buildCleanMonths(rng, annualTurnover);
    cleanFirms.push(
      register({
        gstin,
        legalName,
        tradeName,
        location,
        sector,
        filingStatus,
        registrationDate: matureRegDate(rng),
        panMasked: maskedPanFromGstin(gstin),
        address: makeAddress(rng, location),
        directors: Array.from({ length: rng.int(1, 3) }, () => makeDirectorName(rng)),
        contactEmail: makeEmail(rng, tradeName),
        annualTurnover,
        turnoverBand: bandFor(annualTurnover).label,
        monthly,
        tags: {},
      }),
    );
  }

  // =================================================================
  // Ordinary supply chains so non-flagged firms ALSO have a small network.
  // Give each clean firm 1–3 supplier links to other clean firms (normal,
  // non-suspicious supply edges). Keep it deterministic.
  // =================================================================
  for (const f of cleanFirms) {
    const nLinks = rng.int(1, 3);
    for (let k = 0; k < nLinks; k++) {
      const supplier = rng.pick(cleanFirms);
      if (supplier.gstin === f.gstin) continue;
      links.push({
        fromGstin: supplier.gstin,
        toGstin: f.gstin,
        type: 'Supply',
        transactionValue: rng.money(5e5, 4e7, 1e4),
        suspicious: false,
      });
    }
  }

  // A couple of legitimate suppliers into Shivalik & Ganga (so their ego-graph
  // mixes clean + suspicious edges, which reads more credibly).
  for (const target of [shivalik, ganga]) {
    for (let k = 0; k < 3; k++) {
      const supplier = rng.pick(cleanFirms);
      links.push({
        fromGstin: supplier.gstin,
        toGstin: target.gstin,
        type: 'Supply',
        transactionValue: rng.money(8e6, 6e7, 1e5),
        suspicious: false,
      });
    }
  }

  return { firms, byGstin, links, ringMembers };
}
