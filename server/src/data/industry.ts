/**
 * industry.ts — Genuine GST reference data (additive enrichment).
 * ------------------------------------------------------------------
 * Real-world GST scaffolding that makes each synthetic taxpayer read like an
 * authentic "Search Taxpayer" record on the GST portal:
 *   • HSN / SAC codes + commodity descriptions, themed by sector
 *   • statutory GST rate slabs per sector
 *   • Uttarakhand State Tax jurisdiction map (Commissionerate / Division / Range)
 *   • constitution of business, taxpayer type, nature-of-business catalogs
 *   • the official GSTN mod-36 checksum (so a synthetic GSTIN is FORMAT-valid)
 *
 * None of this changes the carefully-tuned financial figures — it layers
 * descriptive, true-to-domain metadata on top. Everything is still synthetic.
 */

import type { Sector, UKLocation } from '../../../shared/types.js';
import type { Rng } from './rng.js';

/* ------------------------------------------------------------------ *
 * GSTIN checksum (official GSTN Luhn-mod-36 algorithm)
 * ------------------------------------------------------------------ */

const GST_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Compute the 15th GSTIN character (check digit) for a 14-char prefix using the
 * exact algorithm GSTN uses. This means our synthetic GSTINs pass a real
 * format+checksum validator — while the embedded PAN block remains fabricated,
 * so they correspond to no live registration.
 */
export function gstinCheckDigit(first14: string): string {
  const N = GST_ALPHABET.length; // 36
  let factor = 2;
  let sum = 0;
  for (let i = first14.length - 1; i >= 0; i--) {
    const cp = GST_ALPHABET.indexOf(first14[i].toUpperCase());
    const addend = cp < 0 ? 0 : cp * factor;
    sum += Math.floor(addend / N) + (addend % N);
    factor = factor === 2 ? 1 : 2;
  }
  const checkCp = (N - (sum % N)) % N;
  return GST_ALPHABET[checkCp];
}

/* ------------------------------------------------------------------ *
 * HSN / SAC commodity catalog (themed by sector)
 * ------------------------------------------------------------------ */

export interface Commodity {
  /** HSN (goods) or SAC (services) code. */
  hsn: string;
  description: string;
  /** Statutory GST rate for this line (%). */
  rate: number;
  /** true for services (SAC) rather than goods (HSN). */
  service?: boolean;
}

/**
 * A few realistic commodities per sector. The first entry is treated as the
 * firm's "primary commodity" headline. Codes and rates reflect actual GST
 * classifications (illustrative — slabs do change over time).
 */
export const SECTOR_COMMODITIES: Record<Sector, Commodity[]> = {
  Pharmaceuticals: [
    { hsn: '3004', description: 'Medicaments (formulations), packaged for retail', rate: 12 },
    { hsn: '3003', description: 'Medicaments, bulk / not in measured doses', rate: 12 },
    { hsn: '2941', description: 'Antibiotics (bulk drugs / APIs)', rate: 18 },
    { hsn: '3002', description: 'Vaccines & immunological products', rate: 5 },
    { hsn: '9018', description: 'Medical / surgical instruments & appliances', rate: 12 },
  ],
  'Auto Components': [
    { hsn: '8708', description: 'Parts & accessories of motor vehicles', rate: 28 },
    { hsn: '8409', description: 'Parts for internal-combustion engines', rate: 28 },
    { hsn: '8483', description: 'Gears, gearing & transmission shafts', rate: 18 },
    { hsn: '4011', description: 'New pneumatic rubber tyres', rate: 28 },
    { hsn: '8512', description: 'Electrical lighting / signalling equipment', rate: 28 },
  ],
  FMCG: [
    { hsn: '2106', description: 'Food preparations not elsewhere specified', rate: 18 },
    { hsn: '3401', description: 'Soap & organic surface-active products', rate: 18 },
    { hsn: '3305', description: 'Preparations for use on the hair', rate: 18 },
    { hsn: '1905', description: 'Biscuits, rusks & baked goods', rate: 18 },
    { hsn: '0902', description: 'Tea, whether or not flavoured', rate: 5 },
  ],
  Packaging: [
    { hsn: '3923', description: 'Plastic articles for conveyance / packing of goods', rate: 18 },
    { hsn: '4819', description: 'Cartons, boxes & cases of paper/paperboard', rate: 18 },
    { hsn: '3920', description: 'Plastic film, sheets & strip (non-cellular)', rate: 18 },
    { hsn: '7607', description: 'Aluminium foil for packaging', rate: 18 },
    { hsn: '4811', description: 'Coated / laminated paper & paperboard', rate: 18 },
  ],
  Electronics: [
    { hsn: '8504', description: 'Electrical transformers & static converters', rate: 18 },
    { hsn: '8537', description: 'Boards / panels for electric control (switchgear)', rate: 18 },
    { hsn: '8544', description: 'Insulated wire & cable', rate: 18 },
    { hsn: '8536', description: 'Electrical apparatus for switching/protecting circuits', rate: 18 },
    { hsn: '8528', description: 'Monitors, projectors & reception apparatus', rate: 28 },
  ],
  'Hospitality/Hotels': [
    { hsn: '996311', description: 'Room / accommodation services (tariff ≥ ₹7,500)', rate: 18, service: true },
    { hsn: '996332', description: 'Restaurant & catering services', rate: 5, service: true },
    { hsn: '996312', description: 'Accommodation services (tariff ₹1,001–7,500)', rate: 12, service: true },
    { hsn: '999799', description: 'Event, banquet & allied services', rate: 18, service: true },
  ],
  'Real Estate': [
    { hsn: '995411', description: 'Construction of residential buildings', rate: 18, service: true },
    { hsn: '995412', description: 'Construction of commercial / industrial buildings', rate: 18, service: true },
    { hsn: '997212', description: 'Rental / leasing of own non-residential property', rate: 18, service: true },
    { hsn: '995421', description: 'General civil-engineering construction works', rate: 18, service: true },
  ],
  'Timber/Wood': [
    { hsn: '4407', description: 'Wood sawn / chipped lengthwise', rate: 18 },
    { hsn: '4412', description: 'Plywood, veneered panels & laminated wood', rate: 18 },
    { hsn: '4410', description: 'Particle board & oriented strand board', rate: 18 },
    { hsn: '4418', description: "Builders' joinery & carpentry of wood", rate: 18 },
    { hsn: '4401', description: 'Fuel wood & wood chips', rate: 5 },
  ],
  'Transport/Logistics': [
    { hsn: '996511', description: 'Road transport of goods (GTA)', rate: 5, service: true },
    { hsn: '996791', description: 'Goods-transport-agency / freight forwarding', rate: 18, service: true },
    { hsn: '996601', description: 'Rental of road vehicles with operator', rate: 18, service: true },
    { hsn: '996713', description: 'Clearing & forwarding (C&F) agency services', rate: 18, service: true },
  ],
  Trading: [
    { hsn: '7308', description: 'Structures & parts of iron or steel', rate: 18 },
    { hsn: '7214', description: 'Bars & rods of iron / non-alloy steel', rate: 18 },
    { hsn: '7408', description: 'Copper wire', rate: 18 },
    { hsn: '8544', description: 'Insulated wire & cable (resale)', rate: 18 },
    { hsn: '3926', description: 'Other articles of plastics', rate: 18 },
    { hsn: '7204', description: 'Ferrous waste & scrap', rate: 18 },
  ],
};

/** Representative statutory output-GST rate for a sector (headline slab, %). */
export const SECTOR_HEADLINE_RATE: Record<Sector, number> = {
  Pharmaceuticals: 12,
  'Auto Components': 28,
  FMCG: 18,
  Packaging: 18,
  Electronics: 18,
  'Hospitality/Hotels': 18,
  'Real Estate': 18,
  'Timber/Wood': 18,
  'Transport/Logistics': 18,
  Trading: 18,
};

/** Pick 1–3 commodities for a firm; element 0 is its primary commodity. */
export function pickCommodities(rng: Rng, sector: Sector): Commodity[] {
  const pool = SECTOR_COMMODITIES[sector];
  const primary = pool[rng.int(0, pool.length - 1)];
  const extras = pool.filter((c) => c.hsn !== primary.hsn);
  // 0–2 additional lines.
  const n = rng.int(0, 2);
  const chosen: Commodity[] = [primary];
  for (let i = 0; i < n && extras.length > 0; i++) {
    const idx = rng.int(0, extras.length - 1);
    chosen.push(extras[idx]);
    extras.splice(idx, 1);
  }
  return chosen;
}

/* ------------------------------------------------------------------ *
 * Constitution of business / taxpayer type / nature of business
 * ------------------------------------------------------------------ */

export const CONSTITUTIONS: readonly string[] = [
  'Private Limited Company',
  'Public Limited Company',
  'Partnership',
  'Proprietorship',
  'Limited Liability Partnership',
  'Hindu Undivided Family',
];

/** Map a legal-name suffix to its most plausible constitution. */
export function constitutionFromLegalName(rng: Rng, legalName: string): string {
  const n = legalName.toLowerCase();
  if (n.includes('llp')) return 'Limited Liability Partnership';
  if (n.includes('pvt') || n.includes('private')) return 'Private Limited Company';
  if (n.endsWith('& co') || n.includes('enterprises')) {
    return rng.weighted(['Partnership', 'Proprietorship'], [0.6, 0.4]);
  }
  return rng.weighted(
    ['Private Limited Company', 'Partnership', 'Proprietorship', 'Public Limited Company'],
    [0.5, 0.25, 0.18, 0.07],
  );
}

export const TAXPAYER_TYPES: readonly string[] = ['Regular', 'Composition', 'SEZ Unit', 'Casual Taxable Person'];

/** Nature-of-business activities, biased by sector. */
const NATURE_BASE = [
  'Factory / Manufacturing',
  'Wholesale Business',
  'Retail Business',
  'Warehouse / Depot',
  'Office / Sale Office',
  'Supplier of Services',
  'Works Contract',
  'Import',
  'Export',
  'Bonded Warehouse',
  'Leasing Business',
  'Recipient of Goods or Services',
];

export function pickNatureOfBusiness(rng: Rng, sector: Sector): string[] {
  const out = new Set<string>();
  // Sector-led anchor.
  if (sector === 'Hospitality/Hotels' || sector === 'Real Estate' || sector === 'Transport/Logistics') {
    out.add('Supplier of Services');
    if (sector === 'Real Estate') out.add('Works Contract');
    if (sector === 'Transport/Logistics') out.add('Warehouse / Depot');
  } else if (sector === 'Trading') {
    out.add(rng.weighted(['Wholesale Business', 'Retail Business'], [0.7, 0.3]));
    out.add('Office / Sale Office');
  } else {
    out.add('Factory / Manufacturing');
    out.add(rng.weighted(['Wholesale Business', 'Warehouse / Depot'], [0.6, 0.4]));
  }
  // 0–1 extra flavour.
  if (rng.bool(0.45)) out.add(rng.pick(NATURE_BASE));
  return Array.from(out);
}

/* ------------------------------------------------------------------ *
 * Uttarakhand State Tax jurisdiction map
 * ------------------------------------------------------------------ */

export interface Jurisdiction {
  /** State-tax jurisdiction string, e.g. "Uttarakhand · Rudrapur Division · Range-III". */
  state: string;
  /** Central-tax (CGST) jurisdiction string. */
  centre: string;
  division: string;
}

/**
 * Each industrial location maps to a State Tax Division. Real Uttarakhand State
 * GST is organised under the Commissioner of State Tax (Dehradun HQ) into
 * divisions/circles; the names below are realistic for the demo.
 */
const DIVISION_BY_LOCATION: Record<UKLocation, { stateDiv: string; centreDiv: string }> = {
  'Haridwar SIDCUL': { stateDiv: 'Haridwar Division', centreDiv: 'CGST Dehradun Commissionerate, Haridwar Division' },
  Roorkee: { stateDiv: 'Haridwar Division', centreDiv: 'CGST Dehradun Commissionerate, Roorkee Range' },
  'Pantnagar IIE': { stateDiv: 'Rudrapur Division', centreDiv: 'CGST Meerut Zone, Rudrapur Division' },
  Rudrapur: { stateDiv: 'Rudrapur Division', centreDiv: 'CGST Meerut Zone, Rudrapur Division' },
  Sitarganj: { stateDiv: 'Kashipur Division', centreDiv: 'CGST Meerut Zone, Kashipur Division' },
  Kashipur: { stateDiv: 'Kashipur Division', centreDiv: 'CGST Meerut Zone, Kashipur Division' },
  Selaqui: { stateDiv: 'Dehradun Division', centreDiv: 'CGST Dehradun Commissionerate, Selaqui Range' },
  Dehradun: { stateDiv: 'Dehradun Division', centreDiv: 'CGST Dehradun Commissionerate, Dehradun Division' },
  Rishikesh: { stateDiv: 'Dehradun Division', centreDiv: 'CGST Dehradun Commissionerate, Rishikesh Range' },
  Haldwani: { stateDiv: 'Haldwani Division', centreDiv: 'CGST Meerut Zone, Haldwani Division' },
  Kotdwar: { stateDiv: 'Kotdwar Circle', centreDiv: 'CGST Dehradun Commissionerate, Kotdwar Range' },
};

export function jurisdictionFor(rng: Rng, location: UKLocation): Jurisdiction {
  const { stateDiv, centreDiv } = DIVISION_BY_LOCATION[location];
  const range = `Range-${rng.pick(['I', 'II', 'III', 'IV'])}`;
  const ward = `Ward ${rng.int(1, 18)}`;
  return {
    division: stateDiv,
    state: `Uttarakhand · ${stateDiv} · ${range} · ${ward}`,
    centre: centreDiv,
  };
}

/* ------------------------------------------------------------------ *
 * Distinct firm-name builder (kills duplicate trade names)
 * ------------------------------------------------------------------ */

/**
 * Extra name atoms so the prefix×word combinatorial space is large enough to
 * give ~220 firms DISTINCT names. Used together with locality tokens and a
 * uniqueness guard in the generator.
 */
export const EXTRA_NAME_PREFIXES: readonly string[] = [
  'Mansa', 'Roop', 'Shakti', 'Vardaan', 'Tridev', 'Hariom', 'Jageshwar', 'Naina',
  'Corbett', 'Tehri', 'Gangotri', 'Yamunotri', 'Hemkund', 'Valley', 'Sona', 'Vega',
  'Orbit', 'Zenith', 'Vector', 'Synergy', 'Frontier', 'Meridian', 'Cardinal', 'Sterling',
  'Aastha', 'Sankalp', 'Pragati', 'Udyog', 'Bharat', 'Northern', 'Greenline', 'Silverline',
];

/** Locality adjectives drawn from real Uttarakhand town/river names for variety. */
export const LOCALITY_TOKENS: readonly string[] = [
  'Tarai', 'Bhabar', 'Doon', 'Kumaon', 'Garhwal', 'Gaula', 'Kosi', 'Nanda',
  'Shivalik', 'Pindar', 'Ramganga', 'Sharda',
];
