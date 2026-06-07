/**
 * enrich.ts — Deterministic GST profile enrichment.
 * ------------------------------------------------------------------
 * Layers authentic, descriptive GST-portal metadata onto each generated firm
 * WITHOUT disturbing the carefully-tuned financial figures or the risk engine.
 *
 * Determinism: every derived field is produced by a per-firm RNG seeded from a
 * hash of the firm's GSTIN, so the enrichment is byte-stable across boots (it
 * does not consume the main generation RNG stream). The fields mirror what an
 * officer sees on the GST portal's "Search Taxpayer" view:
 *   constitution of business · taxpayer type · nature of business ·
 *   State + Centre jurisdiction · registration status · HSN/SAC commodities.
 */

import type { GstCommodity, Jurisdiction, RegistrationStatus } from '../../../shared/types.js';
import { makeRng, MASTER_SEED } from './rng.js';
import type { RawFirm } from './generate.js';
import {
  pickCommodities,
  jurisdictionFor,
  constitutionFromLegalName,
  pickNatureOfBusiness,
} from './industry.js';

/** The descriptive fields layered onto a firm's public profile. */
export interface FirmEnrichment {
  registrationStatus: RegistrationStatus;
  primaryCommodity: string; // "8504 — Electrical transformers"
  constitution: string;
  taxpayerType: string;
  natureOfBusiness: string[];
  jurisdiction: Jurisdiction;
  gstRate: number; // statutory rate (%) of the primary commodity line
  commodities: GstCommodity[];
}

/** FNV-1a 32-bit hash → uint32, used to derive a stable per-firm seed. */
function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Derive a registration status that reads true to enforcement reality: shell
 * ring members are suspended pending action, non-filing phantom suppliers are
 * mostly suspended or cancelled, everyone else is active.
 */
function deriveStatus(firm: RawFirm, rng: ReturnType<typeof makeRng>): RegistrationStatus {
  if (firm.tags.ring) return 'Suspended'; // registration suspended pending fake-firm probe
  if (firm.tags.phantomSupplier || firm.filingStatus === 'Non-filer') {
    return rng.weighted<RegistrationStatus>(
      ['Cancelled', 'Suspended', 'Active'],
      [0.45, 0.45, 0.1],
    );
  }
  if (firm.tags.topRedFlag || firm.tags.missingMiddle) return 'Active'; // live, under investigation
  // A small slice of ordinary "Irregular" filers are suspended for non-compliance.
  if (firm.filingStatus === 'Irregular' && rng.bool(0.08)) return 'Suspended';
  return 'Active';
}

/** Compute all enrichment fields for a firm (deterministic on the GSTIN). */
export function enrichFirm(firm: RawFirm): FirmEnrichment {
  const rng = makeRng(MASTER_SEED ^ hashSeed(firm.gstin));

  const commodities = pickCommodities(rng, firm.sector);
  const primary = commodities[0];
  const primaryCommodity = `${primary.hsn} — ${primary.description}`;

  const constitution = constitutionFromLegalName(rng, firm.legalName);
  const natureOfBusiness = pickNatureOfBusiness(rng, firm.sector);
  const jurisdiction = jurisdictionFor(rng, firm.location);

  // Composition scheme is only available below the ₹1.5 Cr turnover threshold;
  // above it firms are Regular (a couple of SIDCUL exporters are SEZ units).
  let taxpayerType: string;
  if (firm.annualTurnover < 1.5e8) {
    taxpayerType = rng.weighted(['Composition', 'Regular'], [0.45, 0.55]);
  } else if (firm.sector === 'Electronics' && firm.annualTurnover > 5e9 && rng.bool(0.15)) {
    taxpayerType = 'SEZ Unit';
  } else {
    taxpayerType = 'Regular';
  }

  const registrationStatus = deriveStatus(firm, rng);

  return {
    registrationStatus,
    primaryCommodity,
    constitution,
    taxpayerType,
    natureOfBusiness,
    jurisdiction,
    gstRate: primary.rate,
    commodities,
  };
}
