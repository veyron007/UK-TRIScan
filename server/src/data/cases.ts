/**
 * cases.ts — Investigation worklist (mutable in-memory case store).
 * ------------------------------------------------------------------
 * Builds InvestigationCase[] from flagged firms + the ring:
 *   • RING-STG-01 → ONE consolidated Critical case.
 *   • Shivalik Transformers (top red flag) → its own Critical case.
 *   • Ganga Electricals (missing-middle) → its own High case.
 *   • Remaining flagged firms → one case each, priority by score.
 * Case state is mutable (assign / setStatus) and resets on restart.
 * IDs are CASE-2026-NNN, assigned deterministically in a stable order.
 */

import type {
  CasePriority,
  CaseStatus,
  InvestigationCase,
} from '../../../shared/types.js';
import type { Rng } from './rng.js';
import type { RawFirm } from './generate.js';
import { RING_ID } from './generate.js';
import type { RiskResult } from './riskEngine.js';
import { OFFICERS } from './catalogs.js';

export const CASE_STATUSES: readonly CaseStatus[] = [
  'New',
  'Assigned',
  'Under Investigation',
  'Recovered',
  'Closed',
];

export const CASE_PRIORITIES: readonly CasePriority[] = [
  'Critical',
  'High',
  'Medium',
  'Low',
];

/** As-of date drives deterministic created/updated timestamps. */
const AS_OF_MS = Date.parse('2026-06-07T09:30:00+05:30');
const DAY = 86400000;

function isoFrom(daysAgo: number): string {
  return new Date(AS_OF_MS - daysAgo * DAY).toISOString();
}

function priorityFor(score: number): CasePriority {
  if (score >= 90) return 'Critical';
  if (score >= 75) return 'High';
  if (score >= 55) return 'Medium';
  return 'Low';
}

/** Compact crore string. */
function cr(n: number): string {
  return `₹${(n / 1e7).toFixed(1)} Cr`;
}

/** Deps the builder needs from the assembled dataset. */
export interface CaseDeps {
  firms: RawFirm[];
  risk: Map<string, RiskResult>;
  ringMembers: string[];
  byGstin: Map<string, RawFirm>;
  rng: Rng;
}

/** Mutable in-memory case store with assign/setStatus mutators. */
export class CaseStore {
  private cases: InvestigationCase[] = [];

  constructor(initial: InvestigationCase[]) {
    this.cases = initial;
  }

  list(): InvestigationCase[] {
    return this.cases;
  }

  get(id: string): InvestigationCase | undefined {
    return this.cases.find((c) => c.id === id);
  }

  /** Assign an officer; promote a New case to Assigned. Returns updated case. */
  assign(id: string, officer: string): InvestigationCase | undefined {
    const c = this.get(id);
    if (!c) return undefined;
    c.assignedOfficer = officer;
    if (c.status === 'New') c.status = 'Assigned';
    c.updatedAt = new Date().toISOString();
    return c;
  }

  /** Set a case status. Returns the updated case, or undefined if not found. */
  setStatus(id: string, status: CaseStatus): InvestigationCase | undefined {
    const c = this.get(id);
    if (!c) return undefined;
    c.status = status;
    c.updatedAt = new Date().toISOString();
    return c;
  }

  activeCount(): number {
    // "Active" = anything not Closed and not Recovered.
    return this.cases.filter((c) => c.status !== 'Closed' && c.status !== 'Recovered').length;
  }

  openInvestigationsCount(): number {
    return this.cases.filter((c) => c.status === 'Under Investigation').length;
  }
}

/**
 * Build the case list + store. Statuses & officers are spread deterministically
 * across the board so the worklist looks realistically in-flight.
 */
export function buildCases(deps: CaseDeps): CaseStore {
  const { firms, risk, ringMembers, byGstin, rng } = deps;
  const out: InvestigationCase[] = [];
  let seq = 1;
  const nextId = (): string => `CASE-2026-${String(seq++).padStart(3, '0')}`;

  // Statuses spread across the board (skewed toward in-flight work).
  const statusCycle: CaseStatus[] = [
    'Under Investigation',
    'Assigned',
    'New',
    'Under Investigation',
    'Recovered',
    'Assigned',
    'New',
    'Closed',
    'Under Investigation',
  ];
  let statusIdx = 0;
  const nextStatus = (): CaseStatus => statusCycle[statusIdx++ % statusCycle.length];

  // --- 1. Consolidated ring case (Critical) ----------------------
  const ringExposure = ringMembers.reduce((a, g) => a + (risk.get(g)?.revenueAtRisk ?? 0), 0);
  const ringTopScore = Math.max(...ringMembers.map((g) => risk.get(g)?.score ?? 0));
  out.push({
    id: nextId(),
    title: `Circular-trading ring ${RING_ID} — Sitarganj/Kashipur fake-ITC syndicate`,
    ringId: RING_ID,
    entityName: `${RING_ID} (${ringMembers.length} shell entities)`,
    status: 'Under Investigation',
    priority: 'Critical',
    assignedOfficer: OFFICERS[3],
    estimatedAmountCr: Math.round((ringExposure / 1e7) * 10) / 10,
    createdAt: isoFrom(21),
    updatedAt: isoFrom(2),
    summary: `Coordinated circular-trading operation: ${ringMembers.length} recently-registered shell trading firms sharing a common principal address and director, passing fake input tax credit in a closed loop with negligible net tax. Aggregate exposure ${cr(
      ringExposure,
    )}. Consolidated for joint investigation and recovery.`,
    riskScore: ringTopScore,
  });

  // --- 2. Top red flag (Shivalik) + missing-middle (Ganga) -------
  const named: Array<{ tag: 'topRedFlag' | 'missingMiddle'; priority: CasePriority }> = [
    { tag: 'topRedFlag', priority: 'Critical' },
    { tag: 'missingMiddle', priority: 'High' },
  ];
  const handled = new Set<string>(ringMembers);

  for (const { tag, priority } of named) {
    const firm = firms.find((f) => f.tags[tag]);
    if (!firm) continue;
    handled.add(firm.gstin);
    const rr = risk.get(firm.gstin)!;
    const topFactor = rr.factors[0];
    out.push({
      id: nextId(),
      title:
        tag === 'topRedFlag'
          ? `${firm.tradeName} — heavy GSTR-1/3B mismatch & unverified ITC`
          : `${firm.tradeName} — missing-middle fake-invoice ITC`,
      gstin: firm.gstin,
      entityName: firm.legalName,
      status: tag === 'topRedFlag' ? 'Under Investigation' : 'Assigned',
      priority,
      assignedOfficer: tag === 'topRedFlag' ? OFFICERS[1] : OFFICERS[0],
      estimatedAmountCr: Math.round((rr.revenueAtRisk / 1e7) * 10) / 10,
      createdAt: isoFrom(tag === 'topRedFlag' ? 28 : 16),
      updatedAt: isoFrom(1),
      summary: `${firm.legalName} (${firm.location}, ${firm.sector}). Model score ${rr.score}/100, estimated exposure ${cr(
        rr.revenueAtRisk,
      )}.${topFactor ? ' ' + topFactor.detail : ''}`,
      riskScore: rr.score,
    });
  }

  // --- 3. Remaining flagged firms, one case each -----------------
  const remaining = firms
    .filter((f) => {
      const rr = risk.get(f.gstin);
      return rr?.flagged && !handled.has(f.gstin);
    })
    .sort((a, b) => (risk.get(b.gstin)!.score - risk.get(a.gstin)!.score));

  for (const firm of remaining) {
    const rr = risk.get(firm.gstin)!;
    const topFactor = rr.factors[0];
    const status = nextStatus();
    // Officer assignment: New cases stay unassigned; others get an officer.
    const assignedOfficer =
      status === 'New' ? undefined : rng.pick(OFFICERS);
    const ageDays = rng.int(1, 35);
    out.push({
      id: nextId(),
      title: `${firm.tradeName} — ${topFactor ? topFactor.label : 'compliance anomaly'}`,
      gstin: firm.gstin,
      entityName: firm.legalName,
      status,
      priority: priorityFor(rr.score),
      assignedOfficer,
      estimatedAmountCr: Math.round((rr.revenueAtRisk / 1e7) * 10) / 10,
      createdAt: isoFrom(ageDays),
      updatedAt: isoFrom(Math.max(0, rng.int(0, ageDays - 1))),
      summary: `${firm.legalName} (${firm.location}, ${firm.sector}). Score ${rr.score}/100, exposure ${cr(
        rr.revenueAtRisk,
      )}.${topFactor ? ' ' + topFactor.detail : ''}`,
      riskScore: rr.score,
    });
  }

  return new CaseStore(out);
}
