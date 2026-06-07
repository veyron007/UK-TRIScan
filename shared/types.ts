/**
 * UK-TRIScan — Shared Type Contract
 * ---------------------------------
 * Single source of truth for the data shapes exchanged between the Express
 * server (/server) and the React client (/client). Both sides import from this
 * file via relative path. Pure types + a few const catalogs — NO runtime logic
 * that depends on Node or the browser, so it is safe to import anywhere.
 *
 * DEMO NOTE: every value produced against these types is synthetic. No real
 * GSTIN, PAN, taxpayer, officer or amount is represented here.
 */

/* ------------------------------------------------------------------ *
 * Enumerations / unions
 * ------------------------------------------------------------------ */

export type FilingStatus = 'Regular' | 'Irregular' | 'Non-filer';

export type RiskTier = 'High' | 'Medium' | 'Low';

export type Sector =
  | 'Pharmaceuticals'
  | 'Auto Components'
  | 'FMCG'
  | 'Packaging'
  | 'Electronics'
  | 'Hospitality/Hotels'
  | 'Real Estate'
  | 'Timber/Wood'
  | 'Transport/Logistics'
  | 'Trading';

/** Real Uttarakhand industrial / commercial locations used for the demo. */
export type UKLocation =
  | 'Haridwar SIDCUL'
  | 'Pantnagar IIE'
  | 'Rudrapur'
  | 'Sitarganj'
  | 'Kashipur'
  | 'Selaqui'
  | 'Dehradun'
  | 'Haldwani'
  | 'Roorkee'
  | 'Rishikesh'
  | 'Kotdwar';

export type CaseStatus =
  | 'New'
  | 'Assigned'
  | 'Under Investigation'
  | 'Recovered'
  | 'Closed';

export type CasePriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type AlertSeverity = 'Critical' | 'High' | 'Medium' | 'Info';

/** GST registration status (mirrors the GST portal's taxpayer status). */
export type RegistrationStatus = 'Active' | 'Suspended' | 'Cancelled';

/* ------------------------------------------------------------------ *
 * GST profile metadata (commodities / jurisdiction)
 * ------------------------------------------------------------------ */

/** A goods (HSN) or services (SAC) line the taxpayer deals in. */
export interface GstCommodity {
  hsn: string; // HSN (goods) or SAC (services) code
  description: string;
  rate: number; // statutory GST rate (%)
  service?: boolean; // true for SAC (services) rather than HSN (goods)
}

/** Tax jurisdiction the registration falls under (State + Centre). */
export interface Jurisdiction {
  /** State-tax jurisdiction, e.g. "Uttarakhand · Rudrapur Division · Range-III · Ward 5". */
  state: string;
  /** Central-tax (CGST) jurisdiction. */
  centre: string;
  /** State-tax division (used for grouping / filters). */
  division: string;
}

/* ------------------------------------------------------------------ *
 * Risk model
 * ------------------------------------------------------------------ */

/**
 * Stable identifiers for each rule in the risk engine. The client uses these
 * codes to drive iconography / colour, so they must not change without also
 * updating the client. Labels + weights live in the engine and CONTRACT.md.
 */
export type RiskFactorCode =
  | 'MISMATCH_1_3B'
  | 'ITC_NO_UPSTREAM'
  | 'CIRCULAR'
  | 'NEW_HIGH_TURNOVER'
  | 'SHARED_CLUSTER'
  | 'EWAY_NO_RETURN'
  | 'NONFILER'
  | 'TURNOVER_SPIKE'
  | 'DORMANT_ACTIVE';

/** One contributing reason behind a firm's risk score (explainability unit). */
export interface RiskFactor {
  code: RiskFactorCode;
  label: string; // human-readable, e.g. "GSTR-1 vs GSTR-3B mismatch"
  contribution: number; // points added to the score (>= 0)
  detail: string; // firm-specific sentence explaining the trigger
}

/* ------------------------------------------------------------------ *
 * Monthly returns
 * ------------------------------------------------------------------ */

export interface MonthlyReturn {
  period: string; // 'YYYY-MM'
  label: string; // 'Apr 2025'
  gstr1: number; // outward tax liability declared in GSTR-1 (₹)
  gstr3b: number; // tax actually discharged via GSTR-3B (₹)
  itcClaimed: number; // input tax credit claimed (₹)
  itcVerified: number; // ITC matched to a filed upstream GSTR-1 (₹)
  ewayBills: number; // count of e-way bills generated
  mismatch: number; // gstr1 - gstr3b (₹); positive => under-paid
}

/* ------------------------------------------------------------------ *
 * Taxpayer (list + detail)
 * ------------------------------------------------------------------ */

export interface TaxpayerSummary {
  gstin: string; // 15-char, starts "05" (Uttarakhand). Synthetic.
  legalName: string;
  tradeName: string;
  location: UKLocation;
  sector: Sector;
  filingStatus: FilingStatus;
  turnoverBand: string; // e.g. "₹50–100 Cr"
  registrationDate: string; // ISO date
  riskScore: number; // 0–100
  riskTier: RiskTier;
  flagged: boolean; // true when the firm contributes to "revenue at risk"
  revenueAtRisk: number; // exposure in ₹ (0 when not flagged)
  topFactors: RiskFactor[]; // up to 3 highest-contribution factors
  registrationStatus: RegistrationStatus; // Active / Suspended / Cancelled
  primaryCommodity: string; // headline HSN/SAC line, e.g. "8504 — Electrical transformers"
}

export interface LinkedEntity {
  gstin: string;
  legalName: string;
  relationship:
    | 'Supplier'
    | 'Recipient'
    | 'Shared Address'
    | 'Shared Director'
    | 'Circular Link';
  transactionValue: number; // ₹
  suspicious: boolean;
  riskTier: RiskTier;
}

export interface TaxpayerDetail extends TaxpayerSummary {
  panMasked: string; // "ABCDE****K" style mask
  address: string; // full principal place of business
  directors: string[];
  contactEmail: string;
  annualTurnover: number; // ₹
  constitution: string; // constitution of business (Pvt Ltd / Partnership / …)
  taxpayerType: string; // Regular / Composition / SEZ Unit / …
  natureOfBusiness: string[]; // e.g. ["Factory / Manufacturing", "Wholesale Business"]
  jurisdiction: Jurisdiction; // State + Centre tax jurisdiction
  gstRate: number; // headline statutory output GST rate (%)
  commodities: GstCommodity[]; // goods/services dealt in (index 0 = primary)
  monthly: MonthlyReturn[]; // last 12 months, oldest -> newest
  factors: RiskFactor[]; // full, ordered breakdown
  totalItcClaimed: number; // ₹ (sum over 12 months)
  totalItcVerified: number; // ₹ (sum over 12 months)
  totalEwayBills: number;
  linkedEntities: LinkedEntity[];
  caseNarrative: string; // generated plain-English risk summary
  ringId?: string; // set when the firm belongs to a circular-trading ring
}

/* ------------------------------------------------------------------ *
 * Network graph
 * ------------------------------------------------------------------ */

export interface GraphNode {
  id: string; // gstin
  name: string; // trade name (short label)
  legalName: string;
  sector: Sector;
  location: UKLocation;
  riskScore: number;
  riskTier: RiskTier;
  isCenter: boolean; // the queried firm
  inRing: boolean; // member of a circular-trading ring
  revenueAtRisk: number; // ₹
}

export interface GraphEdge {
  source: string; // gstin
  target: string; // gstin
  value: number; // transaction value (₹) — drives edge thickness
  type: 'Supply' | 'Shared Address' | 'Shared Director' | 'Circular';
  suspicious: boolean; // render red when true
  label: string; // short edge caption
}

export interface NetworkResponse {
  center: string; // gstin the graph is centred on
  nodes: GraphNode[];
  edges: GraphEdge[];
  ringId?: string; // present when the graph contains a ring
  ringMembers?: string[]; // gstins forming the closed loop, in order
  narrative: string; // plain-English description of the network
}

/* ------------------------------------------------------------------ *
 * Summary / dashboard
 * ------------------------------------------------------------------ */

export interface SectorRisk {
  sector: Sector;
  high: number;
  medium: number;
  low: number;
  revenueAtRiskCr: number; // ₹ crore
}

export interface RiskTrendPoint {
  period: string; // 'YYYY-MM'
  label: string; // 'Apr 2025'
  identifiedCr: number; // revenue-at-risk identified that month (₹ cr)
  recoveredCr: number; // recovered that month (₹ cr)
}

export interface RiskDistributionPoint {
  tier: RiskTier;
  count: number;
}

export interface KpiSummary {
  totalTaxpayers: number;
  highRiskCount: number;
  mediumRiskCount: number;
  lowRiskCount: number;
  revenueAtRiskCr: number; // ₹ crore — EQUALS sum(flagged firm revenueAtRisk)
  recoveredToDateCr: number; // ₹ crore
  activeCases: number;
  openInvestigations: number;
  sectorRisk: SectorRisk[];
  riskTrend: RiskTrendPoint[]; // 12 months; sum(identifiedCr) == revenueAtRiskCr
  riskDistribution: RiskDistributionPoint[];
  topEntities: TaxpayerSummary[]; // top 5 by risk score
  lastRefreshed: string; // ISO timestamp (server boot time)
}

/* ------------------------------------------------------------------ *
 * Paginated taxpayer list
 * ------------------------------------------------------------------ */

export type TaxpayerSortKey =
  | 'riskScore'
  | 'legalName'
  | 'revenueAtRisk'
  | 'registrationDate'
  | 'turnover';

export interface TaxpayerListResponse {
  total: number; // total matching the filter (before pagination)
  page: number; // 1-based
  pageSize: number;
  totalPages: number;
  items: TaxpayerSummary[];
  /** Facet values for building filter dropdowns. */
  sectors: Sector[];
  locations: UKLocation[];
  statuses: FilingStatus[];
}

/* ------------------------------------------------------------------ *
 * Investigation cases
 * ------------------------------------------------------------------ */

export interface InvestigationCase {
  id: string; // e.g. "CASE-2026-014"
  title: string;
  gstin?: string;
  entityName: string;
  ringId?: string;
  status: CaseStatus;
  priority: CasePriority;
  assignedOfficer?: string;
  estimatedAmountCr: number; // ₹ crore
  createdAt: string; // ISO
  updatedAt: string; // ISO
  summary: string;
  riskScore: number;
}

export interface CasesResponse {
  cases: InvestigationCase[];
  officers: string[]; // assignable officers (synthetic names)
  statuses: CaseStatus[];
  priorities: CasePriority[];
}

export interface AssignCaseBody {
  officer: string;
}

export interface UpdateCaseStatusBody {
  status: CaseStatus;
}

/* ------------------------------------------------------------------ *
 * Alerts feed
 * ------------------------------------------------------------------ */

export interface Alert {
  id: string;
  timestamp: string; // ISO
  severity: AlertSeverity;
  gstin?: string;
  entityName: string;
  type: string; // e.g. "GSTR-1/3B mismatch"
  message: string;
}

export interface AlertsResponse {
  alerts: Alert[];
}

/* ------------------------------------------------------------------ *
 * Generic error envelope
 * ------------------------------------------------------------------ */

export interface ApiError {
  error: string;
  detail?: string;
}
