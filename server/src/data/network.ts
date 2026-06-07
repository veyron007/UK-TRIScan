/**
 * network.ts — Fraud-network graph builder.
 * ------------------------------------------------------------------
 * buildNetwork() returns a NetworkResponse:
 *   • No gstin (or a ring member)  → the FULL RING-STG-01 closed loop with
 *     ringMembers in loop order and the Circular edges marked suspicious.
 *   • Any other firm               → its ego-graph (firm + suppliers /
 *     recipients / shared-attribute links).
 * The center node is always isCenter:true.
 */

import type {
  GraphEdge,
  GraphNode,
  NetworkResponse,
} from '../../../shared/types.js';
import type { FirmLink, RawFirm } from './generate.js';
import { RING_ID } from './generate.js';
import type { RiskResult } from './riskEngine.js';
import { networkNarrative } from './narrative.js';

/** Everything the network builder needs from the assembled dataset. */
export interface NetworkDeps {
  byGstin: Map<string, RawFirm>;
  risk: Map<string, RiskResult>;
  links: FirmLink[];
  ringMembers: string[]; // closed-loop order
}

function nodeFor(firm: RawFirm, risk: RiskResult, isCenter: boolean, inRing: boolean): GraphNode {
  return {
    id: firm.gstin,
    name: firm.tradeName,
    legalName: firm.legalName,
    sector: firm.sector,
    location: firm.location,
    riskScore: risk.score,
    riskTier: risk.tier,
    isCenter,
    inRing,
    revenueAtRisk: risk.revenueAtRisk,
  };
}

function edgeLabel(link: FirmLink): string {
  switch (link.type) {
    case 'Circular':
      return 'Circular ITC';
    case 'Shared Address':
      return 'Same address';
    case 'Shared Director':
      return 'Common director';
    case 'Supply':
      return link.transactionValue > 0 ? `Supply ₹${(link.transactionValue / 1e7).toFixed(1)} Cr` : 'Supply';
  }
}

function edgeFor(link: FirmLink): GraphEdge {
  return {
    source: link.fromGstin,
    target: link.toGstin,
    value: link.transactionValue,
    type: link.type,
    suspicious: link.suspicious,
    label: edgeLabel(link),
  };
}

/** Build the full RING-STG-01 closed-loop graph. */
function buildRingGraph(deps: NetworkDeps): NetworkResponse {
  const { byGstin, risk, links, ringMembers } = deps;
  const memberSet = new Set(ringMembers);

  const nodes: GraphNode[] = ringMembers.map((g, i) => {
    const firm = byGstin.get(g)!;
    return nodeFor(firm, risk.get(g)!, i === 0, true);
  });

  // Only the edges among ring members (Circular + Shared Address/Director).
  const edges: GraphEdge[] = links
    .filter((l) => memberSet.has(l.fromGstin) && memberSet.has(l.toGstin))
    .map(edgeFor);

  const center = ringMembers[0];
  const centerFirm = byGstin.get(center)!;
  const suspiciousEdges = edges.filter((e) => e.suspicious).length;

  return {
    center,
    nodes,
    edges,
    ringId: RING_ID,
    ringMembers: [...ringMembers],
    narrative: networkNarrative({
      center: centerFirm,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      suspiciousEdges,
      ringId: RING_ID,
      ringSize: ringMembers.length,
      centerRisk: risk.get(center)!,
    }),
  };
}

/** Build an ego-graph around a non-ring firm. */
function buildEgoGraph(gstin: string, deps: NetworkDeps): NetworkResponse {
  const { byGstin, risk, links } = deps;
  const center = byGstin.get(gstin)!;

  // Gather edges touching the center.
  const touching = links.filter((l) => l.fromGstin === gstin || l.toGstin === gstin);

  // Neighbour set.
  const neighbourIds = new Set<string>();
  for (const l of touching) {
    neighbourIds.add(l.fromGstin === gstin ? l.toGstin : l.fromGstin);
  }
  // Keep the graph readable: cap neighbours at 12 (most-valuable first).
  const ordered = [...neighbourIds]
    .map((id) => {
      const v = touching
        .filter((l) => l.fromGstin === id || l.toGstin === id)
        .reduce((a, b) => a + b.transactionValue, 0);
      return { id, v };
    })
    .sort((a, b) => b.v - a.v)
    .slice(0, 12)
    .map((x) => x.id);
  const keep = new Set<string>([gstin, ...ordered]);

  const nodes: GraphNode[] = [...keep]
    .filter((id) => byGstin.has(id))
    .map((id) => nodeFor(byGstin.get(id)!, risk.get(id)!, id === gstin, false));

  const edges: GraphEdge[] = touching
    .filter((l) => keep.has(l.fromGstin) && keep.has(l.toGstin))
    .map(edgeFor);

  const suspiciousEdges = edges.filter((e) => e.suspicious).length;

  return {
    center: gstin,
    nodes,
    edges,
    narrative: networkNarrative({
      center,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      suspiciousEdges,
      centerRisk: risk.get(gstin)!,
    }),
  };
}

/**
 * buildNetwork — main entry.
 *   • undefined gstin → ring graph (dashboard default).
 *   • ring-member gstin → ring graph (centred on that member's loop).
 *   • known non-ring gstin → ego graph.
 *   • unknown gstin → undefined (route returns 404).
 */
export function buildNetwork(deps: NetworkDeps, gstin?: string): NetworkResponse | undefined {
  if (!gstin) return buildRingGraph(deps);
  if (!deps.byGstin.has(gstin)) return undefined;
  if (deps.ringMembers.includes(gstin)) return buildRingGraph(deps);
  return buildEgoGraph(gstin, deps);
}
