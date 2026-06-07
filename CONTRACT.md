# UK-TRIScan — Build Contract (read me first)

This is the binding spec shared by the server and every client screen. **Do not
deviate.** All TypeScript types are defined in [`shared/types.ts`](shared/types.ts);
import them with a relative path. Every amount is synthetic.

> Product: an AI-style tax-revenue-intelligence & fake-ITC fraud-detection
> dashboard for the **Government of Uttarakhand · State Tax Department (SGST)**.
> This is a **pitch demo** — synthetic in-memory data, no DB, no external calls.

---

## 1. Monetary conventions (CRITICAL — keep amounts internally consistent)

- Internally, all per-firm amounts (`revenueAtRisk`, `transactionValue`,
  `gstr1`, `gstr3b`, `itc*`, `annualTurnover`) are **in rupees** (plain numbers).
- `*Cr` fields are **in crore** (1 crore = 10,000,000 = 1e7 rupees).
- **Invariant A:** `KpiSummary.revenueAtRiskCr === sum(all flagged firms' revenueAtRisk) / 1e7`
  (rounded to 1 decimal). The dashboard headline number must equal the sum of
  flagged firms' exposure.
- **Invariant B:** `sum(KpiSummary.riskTrend[].identifiedCr) === KpiSummary.revenueAtRiskCr`
  (the 12-month trend distributes the total).
- **Invariant C:** `recoveredToDateCr < revenueAtRiskCr` and
  `sum(riskTrend[].recoveredCr) === recoveredToDateCr`.
- Indian formatting in the UI: ₹, lakh/crore grouping, e.g. `₹1,52,40,00,000`
  or `₹152.40 Cr`. Dates display as `DD MMM YYYY` (e.g. `07 Jun 2026`).

## 2. Determinism

- The dataset MUST be identical on every server boot. Use a **seeded PRNG**
  (mulberry32 / sfc32 seeded with a fixed constant, e.g. `0x5347_5354`). No
  `Math.random()`, no `Date.now()` inside the seed/generation path. Use a fixed
  "as-of" date of **2026-06-07** for registration-age and the 12-month window
  (months Jul 2025 … Jun 2026, oldest→newest).

## 3. Dataset shape (~220 taxpayers)

- ~220 Uttarakhand-registered firms. GSTIN format: `05` + 5 letters + 4 digits +
  1 letter (PAN-like 10 block) + 1 entity digit + `Z` + 1 checksum char = 15
  chars. Clearly synthetic; never a real GSTIN.
- Locations (use exactly these): Haridwar SIDCUL, Pantnagar IIE, Rudrapur,
  Sitarganj, Kashipur, Selaqui, Dehradun, Haldwani, Roorkee, Rishikesh, Kotdwar.
- Sectors: Pharmaceuticals, Auto Components, FMCG, Packaging, Electronics,
  Hospitality/Hotels, Real Estate, Timber/Wood, Transport/Logistics, Trading.
- 12 monthly GSTR-1 vs GSTR-3B figures per firm.

### Engineered "wow" patterns (must be visibly correct)

1. **Circular-trading ring** — 5–6 shell firms in Sitarganj/Kashipur passing
   fake ITC in a closed loop (A→B→C→…→A). Recent registration, near-zero net
   tax, GSTR-1/3B mismatch, shared director/address. `ringId = "RING-STG-01"`.
   Must form a closed loop in the network graph and be the default focus of
   `GET /api/network` when no gstin is given.
2. **Missing-middle fake invoice** — a Haridwar SIDCUL electronics/electrical
   firm claiming large ITC from suppliers who never filed GSTR-1 (no upstream
   source). Model a **~₹14 Cr** exposure. `revenueAtRisk ≈ 14e7`.
3. **Top red flag** — a Sitarganj transformer / heavy-electrical manufacturer
   with a **~₹150 Cr** mismatch exposure (`revenueAtRisk ≈ 150e7`). Highest risk
   score, #1 on the dashboard's Top-5.
4. **10–15 medium anomalies** — turnover spikes, GSTR-1 >> 3B, dormant-then-
   active, e-way bills without returns.
5. Remaining ~190 firms are clean/low-risk (don't flag everything; aim ~18–22
   high, ~12–16 medium, rest low).

## 4. Risk engine (rule-based, presented as an "AI/ML risk model")

Transparent weighted sum, clamped 0–100. Each triggered rule produces a
`RiskFactor { code, label, contribution, detail }`. Tiers: **High ≥ 70**,
**Medium 40–69**, **Low < 40**. `flagged = tier !== 'Low'`.

| code               | label                                          | weight (max) |
| ------------------ | ---------------------------------------------- | ------------ |
| `MISMATCH_1_3B`    | GSTR-1 vs GSTR-3B mismatch                     | +22          |
| `ITC_NO_UPSTREAM`  | ITC claimed with no upstream GSTR-1            | +25          |
| `CIRCULAR`         | Circular linkage detected                      | +20          |
| `NEW_HIGH_TURNOVER`| Registration < 6 months + high turnover        | +12          |
| `SHARED_CLUSTER`   | Shared address / PAN cluster                   | +10          |
| `EWAY_NO_RETURN`   | E-way bill activity without returns            | +8           |
| `NONFILER`         | Non-filer for ≥ 2 periods                      | +15          |
| `TURNOVER_SPIKE`   | Sudden turnover spike                          | +9           |
| `DORMANT_ACTIVE`   | Dormant-then-active firm                       | +7           |

- `detail` must be firm-specific (cite the actual mismatch ₹, the month, the
  supplier count, etc.) so the UI can explain WHY. Store the **full ordered
  factor list** in `TaxpayerDetail.factors` and the top 3 in
  `TaxpayerSummary.topFactors`.
- `revenueAtRisk` for a flagged firm is derived from its mismatch / unverified
  ITC (the engine is the single source). Low firms → 0.

## 5. REST API (Express, port 4000, CORS open to 5173)

All JSON. On bad input return appropriate 4xx with `ApiError`. Never throw
uncaught. Prefix `/api`.

| Method + path                       | Returns                | Notes |
| ----------------------------------- | ---------------------- | ----- |
| `GET /api/health`                   | `{status:'ok'}`        | liveness |
| `GET /api/summary`                  | `KpiSummary`           | dashboard tiles, trend, sector, top-5 |
| `GET /api/taxpayers`                | `TaxpayerListResponse` | query: `search, sector, risk(=High/Medium/Low), status, sort(TaxpayerSortKey), dir(asc/desc), page, pageSize` |
| `GET /api/taxpayers/:gstin`         | `TaxpayerDetail`       | 360° profile; 404 if unknown |
| `GET /api/network/:gstin`           | `NetworkResponse`      | ego-graph around firm; suspicious edges flagged |
| `GET /api/network`                  | `NetworkResponse`      | **default = the RING-STG-01 closed loop** |
| `GET /api/cases`                    | `CasesResponse`        | worklist + officer/status/priority catalogs |
| `POST /api/cases/:id/assign`        | `InvestigationCase`    | body `AssignCaseBody`; sets status→Assigned if New |
| `POST /api/cases/:id/status`        | `InvestigationCase`    | body `UpdateCaseStatusBody` |
| `GET /api/alerts`                   | `AlertsResponse`       | newest-first, timestamped |

- Case state is **mutable in memory**; resets on restart (that's fine).
- `GET /api/network` (no param) and `GET /api/network/:gstin` for a ring member
  must both return the full closed loop with `ringMembers` in loop order and the
  connecting `Circular` edges marked `suspicious:true`.

## 6. Client routes (react-router-dom)

| Path                 | Screen                | Page file (default export)            |
| -------------------- | --------------------- | ------------------------------------- |
| `/`                  | Command Dashboard     | `client/src/pages/Dashboard.tsx`      |
| `/taxpayers`         | Taxpayer Explorer     | `client/src/pages/TaxpayerExplorer.tsx` |
| `/taxpayers/:gstin`  | Entity 360° Profile   | `client/src/pages/EntityProfile.tsx`  |
| `/network`           | Fraud Network Graph   | `client/src/pages/NetworkGraph.tsx`   |
| `/network/:gstin`    | (same component)      | `client/src/pages/NetworkGraph.tsx`   |
| `/cases`             | Investigation Worklist| `client/src/pages/Worklist.tsx`       |

Page files are created as compiling **stubs** by the client-infra build and then
**overwritten** by the per-page agents. Page-specific subcomponents go under
`client/src/pages/<area>/` to avoid collisions. Shared primitives live in
`client/src/components/` and `client/src/lib/` (built by client-infra; pages
import, never recreate them).

### Shared client modules (built by client-infra — pages depend on these)

- `client/src/lib/api.ts` — typed fetch client with one function per endpoint
  (`getSummary`, `getTaxpayers(params)`, `getTaxpayer(gstin)`, `getNetwork(gstin?)`,
  `getCases`, `assignCase(id, officer)`, `setCaseStatus(id, status)`, `getAlerts`).
  Base URL from `import.meta.env.VITE_API_BASE ?? 'http://localhost:4000'`.
- `client/src/lib/format.ts` — `inr(n)`, `crore(n)`, `formatDate(iso)`,
  `compactInr(n)` (→ "₹152.40 Cr"), `pct(n)`.
- `client/src/lib/theme.ts` — colour tokens: `riskColor(tier)`,
  brand palette (deep blue `#0b3b6f` / `#0e4d92`, teal `#0e9488`, etc.).
- `client/src/components/` — `AppShell`, `Sidebar`, `TopBar`, `Footer`
  (with the "DEMO DATA — synthetic, for illustration only" badge),
  `Card`, `KpiTile`, `RiskBadge`, `RiskGauge`, `Shimmer`/`Loading`, `EmptyState`,
  `WalkthroughOverlay` (toggleable 5-step pitch overlay), `PageHeader`.

## 7. House style

- Top app bar: title **"UK-TRIScan — Tax Revenue Intelligence"**, subtitle
  **"Government of Uttarakhand · State Tax Department"**, small placeholder SVG
  emblem (circle + mountain motif; NOT a real state emblem).
- Left sidebar nav. Light theme; deep-blue + teal accents; generous spacing;
  rounded cards (`rounded-xl`/`2xl`); soft shadows. Tailwind utility classes.
- Every screen feels live: loading shimmers, hover states, smooth transitions.
- No Lorem Ipsum — all copy realistic & Uttarakhand-specific.
- Footer on every page carries the DEMO badge.

## 8. Tech

- `/client`: Vite + React + TS (strict), Tailwind, Recharts, lucide-react,
  react-router-dom, react-force-graph-2d (network graph).
- `/server`: Node + Express + TS (strict), `tsx` for dev, CORS.
- Root uses npm **workspaces** (`client`, `server`) + `concurrently`:
  `npm install` at root installs both; `npm run dev` runs both
  (server :4000, client :5173). Vite proxies `/api` → `:4000` as a convenience.
