/**
 * store.ts — THE PUBLIC DATA SURFACE used by the Express routes.
 * ==================================================================
 * Everything is built ONCE at module load (deterministic, seeded). The route
 * layer imports the exported functions below; it never touches generate.ts /
 * riskEngine.ts directly.
 *
 * Monetary invariants enforced in getSummary() (CONTRACT.md §1):
 *   A: revenueAtRiskCr === round( Σ flagged revenueAtRisk / 1e7 , 1 )
 *   B: Σ riskTrend[].identifiedCr === revenueAtRiskCr
 *   C: recoveredToDateCr < revenueAtRiskCr  AND
 *      Σ riskTrend[].recoveredCr === recoveredToDateCr
 */

import type {
  Alert,
  AlertsResponse,
  CaseStatus,
  CasesResponse,
  FilingStatus,
  InvestigationCase,
  KpiSummary,
  LinkedEntity,
  MonthlyReturn,
  NetworkResponse,
  RiskDistributionPoint,
  RiskFactor,
  RiskTier,
  RiskTrendPoint,
  Sector,
  SectorRisk,
  TaxpayerDetail,
  TaxpayerListResponse,
  TaxpayerSortKey,
  TaxpayerSummary,
  UKLocation,
} from '../../shared/types.js';

import { makeRng, MASTER_SEED } from './data/rng.js';
import {
  generate,
  MONTH_WINDOW,
  RING_ID,
  type FirmLink,
  type RawFirm,
} from './data/generate.js';
import { computeRisk, type RiskContext, type RiskResult } from './data/riskEngine.js';
import { enrichFirm, type FirmEnrichment } from './data/enrich.js';
import { caseNarrative } from './data/narrative.js';
import { buildNetwork, type NetworkDeps } from './data/network.js';
import {
  buildCases,
  CASE_PRIORITIES,
  CASE_STATUSES,
  type CaseStore,
} from './data/cases.js';
import { buildAlerts } from './data/alerts.js';
import { LOCATIONS, SECTORS, OFFICERS } from './data/catalogs.js';

/* ------------------------------------------------------------------ *
 * One-time build at module load
 * ------------------------------------------------------------------ */

const LAST_REFRESHED = new Date().toISOString(); // per-process boot time

/** Generated raw data. */
const data = generate();

/** Build the risk context (link / ring / cluster topology). */
function buildRiskContext(
  firms: RawFirm[],
  links: FirmLink[],
  ringMembers: string[],
): RiskContext {
  const ringIds = new Map<string, string>();
  for (const g of ringMembers) ringIds.set(g, RING_ID);

  // Phantom-supplier counts: incoming Supply links whose supplier is Non-filer
  // (gstr1 all zero) and the edge is flagged suspicious.
  const byGstin = new Map(firms.map((f) => [f.gstin, f]));
  const phantomSupplierCount = new Map<string, number>();
  const phantomSupplierValue = new Map<string, number>();
  for (const l of links) {
    if (l.type !== 'Supply') continue;
    const supplier = byGstin.get(l.fromGstin);
    if (!supplier) continue;
    const supplierFilesNothing = supplier.monthly.every((m) => m.gstr1 === 0);
    if (supplierFilesNothing) {
      phantomSupplierCount.set(l.toGstin, (phantomSupplierCount.get(l.toGstin) ?? 0) + 1);
      phantomSupplierValue.set(
        l.toGstin,
        (phantomSupplierValue.get(l.toGstin) ?? 0) + l.transactionValue,
      );
    }
  }

  // Shared-address / shared-director cluster counts (others sharing the value).
  const addrGroups = new Map<string, string[]>();
  const dirGroups = new Map<string, string[]>();
  for (const f of firms) {
    const a = f.address.trim().toLowerCase();
    if (!addrGroups.has(a)) addrGroups.set(a, []);
    addrGroups.get(a)!.push(f.gstin);
    for (const d of f.directors) {
      const key = d.trim().toLowerCase();
      if (!dirGroups.has(key)) dirGroups.set(key, []);
      dirGroups.get(key)!.push(f.gstin);
    }
  }
  const sharedAddressCount = new Map<string, number>();
  const sharedDirectorCount = new Map<string, number>();
  for (const f of firms) {
    const a = f.address.trim().toLowerCase();
    const group = addrGroups.get(a) ?? [];
    if (group.length > 1) sharedAddressCount.set(f.gstin, group.length - 1);
    let maxDir = 0;
    for (const d of f.directors) {
      const dg = dirGroups.get(d.trim().toLowerCase()) ?? [];
      maxDir = Math.max(maxDir, dg.length - 1);
    }
    if (maxDir > 0) sharedDirectorCount.set(f.gstin, maxDir);
  }

  return {
    ringIds,
    ringMembers,
    phantomSupplierCount,
    phantomSupplierValue,
    sharedAddressCount,
    sharedDirectorCount,
  };
}

const ctx = buildRiskContext(data.firms, data.links, data.ringMembers);

/** Compute risk for every firm (deterministic). */
const riskByGstin = new Map<string, RiskResult>();
for (const f of data.firms) {
  riskByGstin.set(f.gstin, computeRisk(f, ctx));
}

/** Derive GST-portal profile metadata for every firm (deterministic). */
const enrichByGstin = new Map<string, FirmEnrichment>();
for (const f of data.firms) {
  enrichByGstin.set(f.gstin, enrichFirm(f));
}

/* ------------------------------------------------------------------ *
 * Assemble TaxpayerSummary / TaxpayerDetail
 * ------------------------------------------------------------------ */

function summaryFor(firm: RawFirm): TaxpayerSummary {
  const rr = riskByGstin.get(firm.gstin)!;
  const en = enrichByGstin.get(firm.gstin)!;
  return {
    gstin: firm.gstin,
    legalName: firm.legalName,
    tradeName: firm.tradeName,
    location: firm.location,
    sector: firm.sector,
    filingStatus: firm.filingStatus,
    turnoverBand: firm.turnoverBand,
    registrationDate: firm.registrationDate,
    riskScore: rr.score,
    riskTier: rr.tier,
    flagged: rr.flagged,
    revenueAtRisk: rr.revenueAtRisk,
    topFactors: rr.factors.slice(0, 3),
    registrationStatus: en.registrationStatus,
    primaryCommodity: en.primaryCommodity,
  };
}

/** Build the LinkedEntity list for a firm's 360° profile. */
function linkedEntitiesFor(firm: RawFirm): LinkedEntity[] {
  const out: LinkedEntity[] = [];
  const seen = new Set<string>();
  for (const l of data.links) {
    let otherGstin: string | undefined;
    let relationship: LinkedEntity['relationship'] | undefined;
    if (l.fromGstin === firm.gstin) {
      otherGstin = l.toGstin;
      relationship = l.type === 'Supply' ? 'Recipient' : mapRelationship(l.type);
    } else if (l.toGstin === firm.gstin) {
      otherGstin = l.fromGstin;
      relationship = l.type === 'Supply' ? 'Supplier' : mapRelationship(l.type);
    }
    if (!otherGstin || !relationship) continue;
    const other = data.byGstin.get(otherGstin);
    if (!other) continue;
    const key = `${otherGstin}:${relationship}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const orr = riskByGstin.get(otherGstin)!;
    out.push({
      gstin: otherGstin,
      legalName: other.legalName,
      relationship,
      transactionValue: l.transactionValue,
      suspicious: l.suspicious,
      riskTier: orr.tier,
    });
  }
  // Most material / suspicious first.
  out.sort((a, b) => {
    if (a.suspicious !== b.suspicious) return a.suspicious ? -1 : 1;
    return b.transactionValue - a.transactionValue;
  });
  return out;
}

function mapRelationship(t: FirmLink['type']): LinkedEntity['relationship'] {
  switch (t) {
    case 'Shared Address':
      return 'Shared Address';
    case 'Shared Director':
      return 'Shared Director';
    case 'Circular':
      return 'Circular Link';
    case 'Supply':
      return 'Supplier';
  }
}

function detailFor(firm: RawFirm): TaxpayerDetail {
  const rr = riskByGstin.get(firm.gstin)!;
  const en = enrichByGstin.get(firm.gstin)!;
  const base = summaryFor(firm);
  const totalItcClaimed = firm.monthly.reduce((a, m) => a + m.itcClaimed, 0);
  const totalItcVerified = firm.monthly.reduce((a, m) => a + m.itcVerified, 0);
  const totalEwayBills = firm.monthly.reduce((a, m) => a + m.ewayBills, 0);
  return {
    ...base,
    panMasked: firm.panMasked,
    address: firm.address,
    directors: [...firm.directors],
    contactEmail: firm.contactEmail,
    annualTurnover: firm.annualTurnover,
    constitution: en.constitution,
    taxpayerType: en.taxpayerType,
    natureOfBusiness: en.natureOfBusiness,
    jurisdiction: en.jurisdiction,
    gstRate: en.gstRate,
    commodities: en.commodities,
    monthly: firm.monthly.map((m): MonthlyReturn => ({ ...m })),
    factors: rr.factors,
    totalItcClaimed,
    totalItcVerified,
    totalEwayBills,
    linkedEntities: linkedEntitiesFor(firm),
    caseNarrative: caseNarrative(firm, rr),
    ringId: ctx.ringIds.get(firm.gstin),
  };
}

// Pre-build summaries (immutable) for fast list queries.
const summaries: TaxpayerSummary[] = data.firms.map(summaryFor);
const summaryByGstin = new Map(summaries.map((s) => [s.gstin, s]));

/* ------------------------------------------------------------------ *
 * Cases + alerts (built once; cases are mutable)
 * ------------------------------------------------------------------ */

const caseRng = makeRng(MASTER_SEED ^ 0xca5e);
const caseStore: CaseStore = buildCases({
  firms: data.firms,
  risk: riskByGstin,
  ringMembers: data.ringMembers,
  byGstin: data.byGstin,
  rng: caseRng,
});

const alertRng = makeRng(MASTER_SEED ^ 0xa1e7);
const alerts: Alert[] = buildAlerts({
  firms: data.firms,
  risk: riskByGstin,
  ringMembers: data.ringMembers,
  byGstin: data.byGstin,
  rng: alertRng,
});

const networkDeps: NetworkDeps = {
  byGstin: data.byGstin,
  risk: riskByGstin,
  links: data.links,
  ringMembers: data.ringMembers,
};

/* ------------------------------------------------------------------ *
 * Summary / KPI assembly (enforces invariants A, B, C)
 * ------------------------------------------------------------------ */

/** Round to 1 decimal place. */
const round1 = (n: number): number => Math.round(n * 10) / 10;

let cachedSummary: KpiSummary | null = null;

function buildSummary(): KpiSummary {
  const flagged = summaries.filter((s) => s.flagged);
  const high = summaries.filter((s) => s.riskTier === 'High').length;
  const medium = summaries.filter((s) => s.riskTier === 'Medium').length;
  const low = summaries.filter((s) => s.riskTier === 'Low').length;

  // Invariant A: headline equals sum of flagged exposure / 1e7, 1 dp.
  const totalExposure = flagged.reduce((a, s) => a + s.revenueAtRisk, 0);
  const revenueAtRiskCr = round1(totalExposure / 1e7);

  // ---- Sector risk breakdown -----------------------------------
  const sectorRisk: SectorRisk[] = SECTORS.map((sector) => {
    const inSector = summaries.filter((s) => s.sector === sector);
    const exposure = inSector
      .filter((s) => s.flagged)
      .reduce((a, s) => a + s.revenueAtRisk, 0);
    return {
      sector,
      high: inSector.filter((s) => s.riskTier === 'High').length,
      medium: inSector.filter((s) => s.riskTier === 'Medium').length,
      low: inSector.filter((s) => s.riskTier === 'Low').length,
      revenueAtRiskCr: round1(exposure / 1e7),
    };
  });

  // ---- Risk trend (12 months) — Invariants B & C ---------------
  // Distribute the TOTAL revenueAtRiskCr across the 12 months deterministically
  // (escalating weights), making the last bucket absorb the rounding remainder
  // so Σ identifiedCr === revenueAtRiskCr EXACTLY.
  const idWeights = MONTH_WINDOW.map((_, i) => 0.5 + i * 0.14);
  const idSum = idWeights.reduce((a, b) => a + b, 0);
  const identified: number[] = idWeights.map((w) => round1((revenueAtRiskCr * w) / idSum));
  // Fix rounding drift on the final month.
  const idDrift = round1(revenueAtRiskCr - identified.reduce((a, b) => a + b, 0));
  identified[identified.length - 1] = round1(identified[identified.length - 1] + idDrift);

  // Recovered to date: strictly less than total (Invariant C). ~21% recovered,
  // weighted toward earlier months (older cases are further along).
  const recoveredToDateCr = round1(revenueAtRiskCr * 0.21);
  const recWeights = MONTH_WINDOW.map((_, i) => 1.2 - i * 0.07).map((w) => Math.max(0.05, w));
  const recSum = recWeights.reduce((a, b) => a + b, 0);
  const recovered: number[] = recWeights.map((w) => round1((recoveredToDateCr * w) / recSum));
  const recDrift = round1(recoveredToDateCr - recovered.reduce((a, b) => a + b, 0));
  recovered[recovered.length - 1] = round1(recovered[recovered.length - 1] + recDrift);

  const riskTrend: RiskTrendPoint[] = MONTH_WINDOW.map((slot, i) => ({
    period: slot.period,
    label: slot.label,
    identifiedCr: identified[i],
    recoveredCr: recovered[i],
  }));

  // ---- Risk distribution ---------------------------------------
  const riskDistribution: RiskDistributionPoint[] = [
    { tier: 'High', count: high },
    { tier: 'Medium', count: medium },
    { tier: 'Low', count: low },
  ];

  // ---- Top 5 entities by score ---------------------------------
  const topEntities = [...summaries]
    .sort((a, b) => b.riskScore - a.riskScore || b.revenueAtRisk - a.revenueAtRisk)
    .slice(0, 5);

  return {
    totalTaxpayers: summaries.length,
    highRiskCount: high,
    mediumRiskCount: medium,
    lowRiskCount: low,
    revenueAtRiskCr,
    recoveredToDateCr,
    activeCases: caseStore.activeCount(),
    openInvestigations: caseStore.openInvestigationsCount(),
    sectorRisk,
    riskTrend,
    riskDistribution,
    topEntities,
    lastRefreshed: LAST_REFRESHED,
  };
}

/* ================================================================== *
 * PUBLIC API
 * ================================================================== */

export function getSummary(): KpiSummary {
  // activeCases/openInvestigations reflect mutable case state, so rebuild
  // those counts each call but cache the deterministic heavy parts.
  if (!cachedSummary) cachedSummary = buildSummary();
  return {
    ...cachedSummary,
    activeCases: caseStore.activeCount(),
    openInvestigations: caseStore.openInvestigationsCount(),
  };
}

export interface TaxpayerQuery {
  search?: string;
  sector?: string;
  location?: string;
  risk?: string; // High | Medium | Low
  status?: string; // FilingStatus
  sort?: string; // TaxpayerSortKey
  dir?: string; // asc | desc
  page?: number | string;
  pageSize?: number | string;
}

const VALID_SORTS: readonly TaxpayerSortKey[] = [
  'riskScore',
  'legalName',
  'revenueAtRisk',
  'registrationDate',
  'turnover',
];

function turnoverOf(s: TaxpayerSummary): number {
  // turnoverBand is a label; for sorting use the firm's annual turnover.
  const firm = data.byGstin.get(s.gstin);
  return firm?.annualTurnover ?? 0;
}

export function listTaxpayers(query: TaxpayerQuery): TaxpayerListResponse {
  let items = summaries.slice();

  // --- Filtering ---
  const search = (query.search ?? '').trim().toLowerCase();
  if (search) {
    items = items.filter(
      (s) =>
        s.legalName.toLowerCase().includes(search) ||
        s.tradeName.toLowerCase().includes(search) ||
        s.gstin.toLowerCase().includes(search),
    );
  }
  if (query.sector && SECTORS.includes(query.sector as Sector)) {
    items = items.filter((s) => s.sector === query.sector);
  }
  if (query.location && LOCATIONS.includes(query.location as UKLocation)) {
    items = items.filter((s) => s.location === query.location);
  }
  if (query.risk && (['High', 'Medium', 'Low'] as RiskTier[]).includes(query.risk as RiskTier)) {
    items = items.filter((s) => s.riskTier === query.risk);
  }
  const validStatuses: FilingStatus[] = ['Regular', 'Irregular', 'Non-filer'];
  if (query.status && validStatuses.includes(query.status as FilingStatus)) {
    items = items.filter((s) => s.filingStatus === query.status);
  }

  // --- Sorting ---
  const sortKey: TaxpayerSortKey = VALID_SORTS.includes(query.sort as TaxpayerSortKey)
    ? (query.sort as TaxpayerSortKey)
    : 'riskScore';
  const dir = query.dir === 'asc' ? 'asc' : 'desc';
  const mul = dir === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case 'riskScore':
        cmp = a.riskScore - b.riskScore;
        break;
      case 'legalName':
        cmp = a.legalName.localeCompare(b.legalName);
        break;
      case 'revenueAtRisk':
        cmp = a.revenueAtRisk - b.revenueAtRisk;
        break;
      case 'registrationDate':
        cmp = a.registrationDate.localeCompare(b.registrationDate);
        break;
      case 'turnover':
        cmp = turnoverOf(a) - turnoverOf(b);
        break;
    }
    if (cmp === 0) cmp = a.gstin.localeCompare(b.gstin); // stable tiebreak
    return cmp * mul;
  });

  // --- Pagination (clamped) ---
  const total = items.length;
  let pageSize = clampInt(query.pageSize, 20, 1, 200);
  let page = clampInt(query.page, 1, 1, Number.MAX_SAFE_INTEGER);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages) page = totalPages;
  const start = (page - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);

  return {
    total,
    page,
    pageSize,
    totalPages,
    items: pageItems,
    sectors: [...SECTORS],
    locations: [...LOCATIONS],
    statuses: validStatuses,
  };
}

function clampInt(v: unknown, dflt: number, min: number, max: number): number {
  const n = typeof v === 'string' ? parseInt(v, 10) : typeof v === 'number' ? v : NaN;
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function getTaxpayer(gstin: string): TaxpayerDetail | undefined {
  const firm = data.byGstin.get(gstin);
  if (!firm) return undefined;
  return detailFor(firm);
}

export function getNetwork(gstin?: string): NetworkResponse | undefined {
  return buildNetwork(networkDeps, gstin);
}

export function getCases(): CasesResponse {
  return {
    cases: caseStore.list(),
    officers: [...OFFICERS],
    statuses: [...CASE_STATUSES],
    priorities: [...CASE_PRIORITIES],
  };
}

export function assignCase(id: string, officer: string): InvestigationCase | undefined {
  return caseStore.assign(id, officer);
}

export function setCaseStatus(id: string, status: CaseStatus): InvestigationCase | undefined {
  return caseStore.setStatus(id, status);
}

export function getAlerts(): AlertsResponse {
  return { alerts };
}

/** Exposed for the route layer / tests that need the officer catalog. */
export const OFFICER_CATALOG: readonly string[] = OFFICERS;
