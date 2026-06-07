/**
 * narrative.ts — Plain-English explanation generators.
 * ------------------------------------------------------------------
 * Turns the engine's structured risk output into a few human sentences a
 * State Tax officer can paste into a file noting. All copy is deterministic
 * (no randomness) and cites the actual rupee figures behind the score.
 */

import type { RiskTier } from '../../../shared/types.js';
import type { RawFirm } from './generate.js';
import type { RiskResult } from './riskEngine.js';

/** Compact crore string, e.g. "₹150.0 Cr". */
function cr(n: number): string {
  return `₹${(n / 1e7).toFixed(1)} Cr`;
}

function tierPhrase(tier: RiskTier): string {
  switch (tier) {
    case 'High':
      return 'a HIGH-risk entity warranting immediate investigation';
    case 'Medium':
      return 'a MEDIUM-risk entity flagged for closer monitoring';
    case 'Low':
      return 'a LOW-risk, broadly compliant entity';
  }
}

/**
 * caseNarrative — a few sentences explaining one firm's risk, citing its top
 * factors and the rupee exposure. Used for TaxpayerDetail.caseNarrative.
 */
export function caseNarrative(firm: RawFirm, risk: RiskResult): string {
  if (risk.tier === 'Low') {
    return `${firm.legalName} (${firm.tradeName}), ${firm.sector} sector at ${firm.location}, scores ${risk.score}/100 and is assessed as ${tierPhrase(
      risk.tier,
    )}. GSTR-1 and GSTR-3B are broadly reconciled and input tax credit is substantially verified against upstream returns. No material revenue exposure has been identified; the firm appears in routine surveillance only.`;
  }

  const top = risk.factors.slice(0, 3);
  const reasonList =
    top.length > 0
      ? top.map((f) => f.label.toLowerCase()).join('; ')
      : 'multiple compliance anomalies';

  const lead = `${firm.legalName} (${firm.tradeName}), a ${firm.sector} entity at ${firm.location}, is assessed as ${tierPhrase(
    risk.tier,
  )} with a model score of ${risk.score}/100 and an estimated revenue exposure of ${cr(
    risk.revenueAtRisk,
  )}.`;

  const why = `The score is driven primarily by: ${reasonList}.`;

  // Pull the most specific top-factor detail for a concrete second sentence.
  const headline = top[0]?.detail
    ? ` ${top[0].detail}`
    : '';

  const action =
    risk.tier === 'High'
      ? ` Recommended action: open a high-priority investigation, issue ASMT-10 scrutiny intimation and verify the upstream supply chain before sanctioning any further ITC.`
      : ` Recommended action: place under enhanced monitoring and seek clarification on the flagged periods.`;

  return `${lead} ${why}${headline}${action}`;
}

/**
 * networkNarrative — describes a network/ego-graph in plain English.
 * `center` is the focal firm; `nodeCount`/`edgeCount` summarise the graph;
 * `ringId` is set when the graph is (or contains) a circular ring.
 */
export function networkNarrative(args: {
  center: RawFirm;
  nodeCount: number;
  edgeCount: number;
  suspiciousEdges: number;
  ringId?: string;
  ringSize?: number;
  centerRisk: RiskResult;
}): string {
  const { center, nodeCount, edgeCount, suspiciousEdges, ringId, ringSize, centerRisk } = args;

  if (ringId) {
    return `This network exposes circular-trading ring ${ringId}: ${
      ringSize ?? nodeCount
    } shell trading entities registered in the Sitarganj–Kashipur belt, linked in a closed loop (A→B→…→A) through which fake input tax credit is recycled with near-zero net tax discharge. The members share a common principal address and director, registered within the last six months, and collectively report large GSTR-1 turnover against negligible GSTR-3B payment. Every edge in the loop is treated as suspicious. The ring is a coordinated fake-ITC operation rather than an isolated defaulter.`;
  }

  const riskClause =
    centerRisk.tier === 'Low'
      ? 'and presents a largely ordinary supply network'
      : `and ${suspiciousEdges} of its ${edgeCount} connection(s) are flagged as suspicious`;

  return `Ego-graph centred on ${center.legalName} (${center.tradeName}). The network spans ${nodeCount} entit${
    nodeCount === 1 ? 'y' : 'ies'
  } and ${edgeCount} relationship(s) ${riskClause}. ${
    centerRisk.tier !== 'Low' && suspiciousEdges > 0
      ? 'The suspicious edges represent supply received from upstream parties that have not filed corresponding outward returns, breaking the ITC chain. Officers should verify these counterparties before accepting the firm’s credit claims.'
      : 'Counterparties file regularly and transaction values are consistent with the firm’s declared profile.'
  }`;
}
