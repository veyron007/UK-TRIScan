/**
 * catalogs.ts — Static reference data for the synthetic generator.
 * ------------------------------------------------------------------
 * Everything here is Uttarakhand-flavoured but entirely fictional. No real
 * firm, officer, director, GSTIN or PAN is represented. These pools feed the
 * deterministic generator in generate.ts.
 */

import type { Sector, UKLocation } from '../../../shared/types.js';

/** The 11 industrial / commercial locations (exactly as the type allows). */
export const LOCATIONS: readonly UKLocation[] = [
  'Haridwar SIDCUL',
  'Pantnagar IIE',
  'Rudrapur',
  'Sitarganj',
  'Kashipur',
  'Selaqui',
  'Dehradun',
  'Haldwani',
  'Roorkee',
  'Rishikesh',
  'Kotdwar',
] as const;

/** The 10 sectors. */
export const SECTORS: readonly Sector[] = [
  'Pharmaceuticals',
  'Auto Components',
  'FMCG',
  'Packaging',
  'Electronics',
  'Hospitality/Hotels',
  'Real Estate',
  'Timber/Wood',
  'Transport/Logistics',
  'Trading',
] as const;

/** Turnover bands shown in the UI (₹). Ordered low→high. */
export interface TurnoverBand {
  label: string;
  min: number; // ₹
  max: number; // ₹
}

export const TURNOVER_BANDS: readonly TurnoverBand[] = [
  { label: '₹0–5 Cr', min: 0, max: 5e7 },
  { label: '₹5–10 Cr', min: 5e7, max: 1e8 },
  { label: '₹10–25 Cr', min: 1e8, max: 2.5e8 },
  { label: '₹25–50 Cr', min: 2.5e8, max: 5e8 },
  { label: '₹50–100 Cr', min: 5e8, max: 1e9 },
  { label: '₹100–250 Cr', min: 1e9, max: 2.5e9 },
  { label: '₹250–500 Cr', min: 2.5e9, max: 5e9 },
  { label: '₹500 Cr+', min: 5e9, max: 1.2e10 },
] as const;

/** Resolve the band whose [min,max) contains a turnover; clamps to last band. */
export function bandFor(turnover: number): TurnoverBand {
  for (const b of TURNOVER_BANDS) {
    if (turnover >= b.min && turnover < b.max) return b;
  }
  return TURNOVER_BANDS[TURNOVER_BANDS.length - 1];
}

/** Synthetic State Tax officers available for case assignment. */
export const OFFICERS: readonly string[] = [
  'Smt. Anjali Rawat, STO',
  'Sh. Mahesh Negi, AC',
  'Smt. Pooja Bisht, STO',
  'Sh. Devendra Pant, DC',
  'Sh. Rajat Bhandari, STO',
  'Smt. Kavita Joshi, AC',
  'Sh. Sandeep Chauhan, STO',
  'Smt. Renu Dhasmana, DC',
  'Sh. Vikram Rana, STO',
  'Smt. Meenakshi Sati, AC',
] as const;

/** Director-name pool for ordinary (non-shell) firms. */
export const DIRECTOR_NAMES: readonly string[] = [
  'Arvind Nautiyal',
  'Sunita Kandpal',
  'Harish Chand Bhatt',
  'Neha Aswal',
  'Pradeep Singh Rawat',
  'Geeta Tamta',
  'Manoj Kumar Goyal',
  'Shalini Uniyal',
  'Ramesh Chandra Sharma',
  'Deepak Bora',
  'Anita Pokhriyal',
  'Yashpal Singh Bisht',
  'Kiran Negi',
  'Subhash Agarwal',
  'Lalit Mohan Joshi',
  'Pushpa Devi Rana',
  'Naveen Khanduri',
  'Tara Datt Semwal',
  'Bhuwan Chandra Tiwari',
  'Madhu Bala Gupta',
  'Surendra Pal Singh',
  'Rekha Bisht',
  'Gopal Das Agrawal',
  'Jagdish Prasad Kandari',
] as const;

/** First-name pool (used with LAST_NAMES to fabricate fresh director names). */
export const FIRST_NAMES: readonly string[] = [
  'Aakash',
  'Bhupendra',
  'Chandan',
  'Dinesh',
  'Gaurav',
  'Himanshu',
  'Jeevan',
  'Kailash',
  'Lokesh',
  'Mohit',
  'Nitin',
  'Pankaj',
  'Rohit',
  'Sachin',
  'Tarun',
  'Umesh',
  'Vinod',
  'Yogesh',
  'Aarti',
  'Bhawana',
  'Chhaya',
  'Divya',
  'Garima',
  'Hema',
  'Jyoti',
  'Komal',
  'Mamta',
  'Nisha',
  'Priya',
  'Sapna',
] as const;

/** Last-name / surname pool — Garhwali / Kumaoni / north-Indian flavoured. */
export const LAST_NAMES: readonly string[] = [
  'Rawat',
  'Negi',
  'Bisht',
  'Bhatt',
  'Pant',
  'Joshi',
  'Bora',
  'Tamta',
  'Nautiyal',
  'Kandpal',
  'Dhasmana',
  'Chauhan',
  'Rana',
  'Sati',
  'Khanduri',
  'Semwal',
  'Pokhriyal',
  'Uniyal',
  'Aswal',
  'Kandari',
  'Agarwal',
  'Goyal',
  'Sharma',
  'Gupta',
  'Tiwari',
  'Mittal',
  'Bansal',
  'Jindal',
] as const;

/**
 * Trade-name word pools, themed by sector, used to build legal/trade names for
 * ordinary firms. Combined with TRADE_SUFFIXES to form e.g.
 * "Himalaya Pharma Industries Pvt Ltd".
 */
export const NAME_PREFIXES: readonly string[] = [
  'Himalaya',
  'Shivalik',
  'Ganga',
  'Nanda',
  'Tarai',
  'Doon',
  'Kumaon',
  'Garhwal',
  'Bhagirathi',
  'Alaknanda',
  'Pindari',
  'Kosi',
  'Sharda',
  'Gomti',
  'Chaukhamba',
  'Trishul',
  'Kedar',
  'Badri',
  'Surya',
  'Ashoka',
  'Devbhoomi',
  'Uttara',
  'Pithora',
  'Almora',
  'Naini',
  'Sterling',
  'Apex',
  'Pinnacle',
  'Unity',
  'Crest',
] as const;

/** Sector-specific middle words that make a name read true to its industry. */
export const SECTOR_WORDS: Record<Sector, readonly string[]> = {
  Pharmaceuticals: ['Pharma', 'Lifesciences', 'Healthcare', 'Bio', 'Remedies', 'Labs'],
  'Auto Components': ['Auto', 'Autotech', 'Motors', 'Components', 'Forgings', 'Castings'],
  FMCG: ['Foods', 'Consumer', 'Products', 'Agro', 'Beverages', 'Naturals'],
  Packaging: ['Packaging', 'Polymers', 'Flexipack', 'Containers', 'Cartons', 'Pack'],
  Electronics: ['Electronics', 'Electricals', 'Power', 'Systems', 'Devices', 'Components'],
  'Hospitality/Hotels': ['Resorts', 'Hotels', 'Hospitality', 'Retreats', 'Inn', 'Stays'],
  'Real Estate': ['Estates', 'Developers', 'Buildcon', 'Infra', 'Realty', 'Projects'],
  'Timber/Wood': ['Timber', 'Woods', 'Plywood', 'Sawmills', 'Forest', 'Boards'],
  'Transport/Logistics': ['Logistics', 'Roadlines', 'Carriers', 'Transport', 'Freight', 'Cargo'],
  Trading: ['Traders', 'Trading', 'Mercantile', 'Enterprises', 'Commodities', 'Distributors'],
};

/** Corporate suffixes (legal-name endings). */
export const TRADE_SUFFIXES: readonly string[] = [
  'Pvt Ltd',
  'Industries Pvt Ltd',
  'Private Limited',
  '& Co',
  'LLP',
  'Enterprises',
  'India Pvt Ltd',
  'Manufacturing Pvt Ltd',
] as const;

/** Street / locality fragments for fabricating principal-place-of-business addresses. */
export const STREET_FRAGMENTS: readonly string[] = [
  'Plot',
  'Khasra No.',
  'Shed No.',
  'Unit',
  'Survey No.',
] as const;

/** Per-location pincodes + an estate / area label, for realistic addresses. */
export const LOCATION_META: Record<UKLocation, { pin: string; area: string; district: string }> = {
  'Haridwar SIDCUL': { pin: '249403', area: 'SIDCUL Integrated Industrial Estate, Bahadrabad', district: 'Haridwar' },
  'Pantnagar IIE': { pin: '263153', area: 'Integrated Industrial Estate, Pantnagar', district: 'Udham Singh Nagar' },
  Rudrapur: { pin: '263153', area: 'Phase II, SIDCUL Industrial Area', district: 'Udham Singh Nagar' },
  Sitarganj: { pin: '262405', area: 'Eldeco SIDCUL Industrial Park', district: 'Udham Singh Nagar' },
  Kashipur: { pin: '244713', area: 'Mahua Khera Ganj Industrial Area', district: 'Udham Singh Nagar' },
  Selaqui: { pin: '248197', area: 'Selaqui Industrial Area', district: 'Dehradun' },
  Dehradun: { pin: '248001', area: 'Niranjanpur Mandi Road', district: 'Dehradun' },
  Haldwani: { pin: '263139', area: 'Kathgodam Industrial Area, Gaulapar', district: 'Nainital' },
  Roorkee: { pin: '247667', area: 'Bhagwanpur Industrial Area', district: 'Haridwar' },
  Rishikesh: { pin: '249201', area: 'Shyampur Industrial Belt', district: 'Dehradun' },
  Kotdwar: { pin: '246149', area: 'Sigaddi Industrial Area', district: 'Pauri Garhwal' },
};

/** Email domain fragments to fabricate plausible contact emails. */
export const EMAIL_DOMAINS: readonly string[] = [
  'gmail.com',
  'rediffmail.com',
  'outlook.com',
  'yahoo.co.in',
  'hotmail.com',
] as const;
