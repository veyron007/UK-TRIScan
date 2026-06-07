/**
 * alerts.ts — Real-time-style alert feed (deterministic).
 * ------------------------------------------------------------------
 * Generates an Alert[] newest-first with timestamps counting back from the
 * fixed as-of moment (2026-06-07). Severity is derived from firm risk. All
 * messages are realistic SGST-domain copy citing the firm's actual signals.
 */

import type {
  Alert,
  AlertSeverity,
  RiskFactorCode,
} from '../../../shared/types.js';
import type { Rng } from './rng.js';
import type { RawFirm } from './generate.js';
import { RING_ID } from './generate.js';
import type { RiskResult } from './riskEngine.js';

/** As-of moment (IST) the feed counts back from. */
const AS_OF_MS = Date.parse('2026-06-07T10:15:00+05:30');
const MINUTE = 60000;

function severityForScore(score: number): AlertSeverity {
  if (score >= 90) return 'Critical';
  if (score >= 70) return 'High';
  if (score >= 40) return 'Medium';
  return 'Info';
}

/** Compact crore string. */
function cr(n: number): string {
  return `₹${(n / 1e7).toFixed(1)} Cr`;
}

/** Map a top risk-factor code to an alert "type" + message builder. */
function alertForFactor(
  firm: RawFirm,
  risk: RiskResult,
  code: RiskFactorCode,
): { type: string; message: string } {
  const detail = risk.factors.find((f) => f.code === code)?.detail ?? '';
  switch (code) {
    case 'MISMATCH_1_3B':
      return {
        type: 'GSTR-1/3B mismatch',
        message: `${firm.tradeName}: outward-liability vs tax-paid divergence detected. ${detail}`,
      };
    case 'ITC_NO_UPSTREAM':
      return {
        type: 'ITC with no upstream',
        message: `${firm.tradeName}: input tax credit claimed against suppliers with no matching GSTR-1. ${detail}`,
      };
    case 'CIRCULAR':
      return {
        type: 'Circular linkage',
        message: `${firm.tradeName}: identified as a node in circular-trading ring ${RING_ID}. ${detail}`,
      };
    case 'NEW_HIGH_TURNOVER':
      return {
        type: 'New high-turnover registration',
        message: `${firm.tradeName}: newly-registered entity reporting unusually high turnover. ${detail}`,
      };
    case 'SHARED_CLUSTER':
      return {
        type: 'Shared-address cluster',
        message: `${firm.tradeName}: clustered with other entities at a shared address/PAN. ${detail}`,
      };
    case 'EWAY_NO_RETURN':
      return {
        type: 'E-way bill anomaly',
        message: `${firm.tradeName}: e-way bill activity without corresponding returns. ${detail}`,
      };
    case 'NONFILER':
      return {
        type: 'Non-filer',
        message: `${firm.tradeName}: returns not filed for multiple consecutive periods. ${detail}`,
      };
    case 'TURNOVER_SPIKE':
      return {
        type: 'Turnover spike',
        message: `${firm.tradeName}: abnormal turnover spike flagged. ${detail}`,
      };
    case 'DORMANT_ACTIVE':
      return {
        type: 'Dormant-then-active',
        message: `${firm.tradeName}: dormant entity abruptly reactivated. ${detail}`,
      };
  }
}

export interface AlertDeps {
  firms: RawFirm[];
  risk: Map<string, RiskResult>;
  ringMembers: string[];
  byGstin: Map<string, RawFirm>;
  rng: Rng;
}

/**
 * Build the alert feed. We surface the highest-risk firms first (most recent
 * timestamps), one alert per flagged firm driven by its top factor, plus a
 * couple of ring-level system alerts.
 */
export function buildAlerts(deps: AlertDeps): Alert[] {
  const { firms, risk, ringMembers, byGstin, rng } = deps;
  const alerts: Alert[] = [];
  let seq = 1;
  const nextId = (): string => `ALERT-${String(seq++).padStart(4, '0')}`;

  // Cumulative "minutes ago" pointer — strictly increasing => newest-first.
  let minutesAgo = rng.int(2, 8);
  const stamp = (): string => {
    const iso = new Date(AS_OF_MS - minutesAgo * MINUTE).toISOString();
    // Advance the pointer by a realistic, deterministic gap.
    minutesAgo += rng.int(7, 240);
    return iso;
  };

  // --- Lead system alert: the ring detection (Critical, freshest) ---
  const ringExposure = ringMembers.reduce((a, g) => a + (risk.get(g)?.revenueAtRisk ?? 0), 0);
  alerts.push({
    id: nextId(),
    timestamp: stamp(),
    severity: 'Critical',
    entityName: `${RING_ID} (${ringMembers.length} entities)`,
    type: 'Circular linkage',
    message: `Circular-trading ring ${RING_ID} detected in the Sitarganj–Kashipur belt: ${ringMembers.length} shell entities recycling fake ITC in a closed loop. Aggregate exposure ${cr(
      ringExposure,
    )}. Consolidated case opened.`,
  });

  // --- Flagged firms, ordered by score desc (highest = freshest) ---
  const flagged = firms
    .filter((f) => risk.get(f.gstin)?.flagged)
    // Ring members already represented by the ring alert; still emit per-firm
    // alerts for variety but keep the consolidated one on top.
    .sort((a, b) => risk.get(b.gstin)!.score - risk.get(a.gstin)!.score);

  for (const firm of flagged) {
    const rr = risk.get(firm.gstin)!;
    const topCode = rr.factors[0]?.code;
    if (!topCode) continue;
    const { type, message } = alertForFactor(firm, rr, topCode);
    alerts.push({
      id: nextId(),
      timestamp: stamp(),
      severity: severityForScore(rr.score),
      gstin: firm.gstin,
      entityName: firm.legalName,
      type,
      message,
    });
  }

  // --- A few informational/system alerts interleaved at the tail ---
  const infoMsgs: Array<{ type: string; message: string }> = [
    {
      type: 'System',
      message: `Risk model recalibration completed across ${firms.length} active registrations in the Uttarakhand jurisdiction.`,
    },
    {
      type: 'System',
      message: `Daily e-way bill reconciliation run finished. ${flagged.length} entities advanced to the investigation worklist.`,
    },
    {
      type: 'System',
      message: `GSTR-3B due-date monitor: non-filer watchlist refreshed for the Sitarganj and Haridwar SIDCUL circles.`,
    },
  ];
  for (const m of infoMsgs) {
    alerts.push({
      id: nextId(),
      timestamp: stamp(),
      severity: 'Info',
      entityName: 'UK-TRIScan',
      type: m.type,
      message: m.message,
    });
  }

  // Guarantee strict newest-first ordering by timestamp.
  alerts.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  return alerts;
}
