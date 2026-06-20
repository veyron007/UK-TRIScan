# UK-TRIScan — Tax Revenue Intelligence

**Government of Uttarakhand · State Tax Department (SGST)** — *pitch demo*

UK-TRIScan is an AI-style tax-revenue-intelligence and fake-ITC (Input Tax
Credit) fraud-detection dashboard for the Uttarakhand State Tax Department. It
ingests GSTR-1 / GSTR-3B filing behaviour, ITC claims, e-way-bill activity and
inter-firm relationships for the State's registered taxpayers, scores every firm
with an explainable risk model, and surfaces the highest-value evasion leads —
circular-trading ITC rings, "missing-middle" fake-invoice chains, and large
GSTR mismatches — on a single command dashboard, with a one-click path from a
red flag to a fully-explained 360° entity profile, an interactive fraud network
graph, and an interactive investigation worklist.

> ⚠️ **This is a demonstration build.** Every taxpayer, GSTIN, PAN, officer,
> amount, return and relationship in this application is **synthetic and
> generated deterministically for illustration only.** It uses **no database,
> no real GSTN/GST data, no external APIs and makes no internet calls.** Nothing
> here represents a real person, firm or tax position.

---

> 📘 **New to the project? Read the [UK-TRIScan Project Explainer](docs/UK-TRIScan-Project-Explainer.md)** —
> a plain-English guide to the problem, the solution, the business case, and how
> it works (written so you can explain it to anyone, technical or not).

---

## What's inside

- **Command Dashboard** — KPI tiles (registered taxpayers, high-risk entities,
  **revenue at risk identified**, recovered-to-date, active cases), a 12-month
  revenue-at-risk trend, sector-risk and risk-distribution charts, a live alerts
  feed, and a **Top-5 high-risk entities** table with one-click drill-down.
- **Taxpayer Explorer** — searchable, filterable, sortable, paginated grid of
  all ~220 firms with colour-coded risk badges.
- **Entity 360° Profile** — full drill-down for one firm: risk gauge, GSTR-1 vs
  GSTR-3B mismatch chart, ITC-claimed-vs-verified panel (with the "no upstream
  credit" red flag), an **explainable risk-factor breakdown**, a linked-entities
  mini-graph, an auto-generated plain-English case narrative, and a
  **GST-portal-style registration panel** (constitution of business, taxpayer
  type, State + Centre jurisdiction, registration status, and the HSN/SAC
  commodities the firm deals in with their statutory GST slabs).
- **Fraud Network Graph** — an interactive force-directed graph that opens
  focused on the **Sitarganj/Kashipur circular-trading ring** so the closed loop
  is immediately visible; search any GSTIN to recentre.
- **Investigation Worklist** — a case-management board; **assign** cases to
  officers and **advance** their status live during the pitch.

### Engineered intelligence (visible in the data)

The synthetic dataset is deliberately seeded with the patterns an investigator
cares about, so the model's output is demonstrably correct:

1. A **circular-trading ring** of 6 shell firms in Sitarganj/Kashipur passing
   fake ITC in a closed loop (shared address + shared director, recent
   registration, near-zero net tax).
2. A **missing-middle fake-invoice case** — *Ganga Electricals*, Haridwar
   SIDCUL — claiming large ITC from suppliers who never filed GSTR-1 (~₹14 Cr).
3. The **single biggest red flag** — *Shivalik Transformers*, Sitarganj — a
   heavy-electrical manufacturer with a ~₹145 Cr GSTR mismatch exposure (top of
   the risk list).
4. ~10–15 **medium-risk anomalies** (turnover spikes, GSTR-1 ≫ 3B,
   dormant-then-active firms, e-way bills without returns).
5. ~190 **clean/low-risk** firms, so the signal is realistic — UK-TRIScan does
   not flag everyone.

### How the "AI risk model" works (for technical reviewers)

The risk score (0–100) is produced by a **transparent, deterministic rule
engine** ([`server/src/data/riskEngine.ts`](server/src/data/riskEngine.ts)),
presented in the UI as an AI/ML risk model with named, weighted contributing
factors — e.g. *GSTR-1 vs GSTR-3B mismatch (+22)*, *ITC claimed with no upstream
GSTR-1 (+25)*, *Circular linkage detected (+20)*, *Non-filer for ≥2 periods
(+15)*. Every firm's score is fully **explainable**: the profile screen shows the
exact factors and firm-specific reasons that produced it. This is intentional —
a production system would swap the rule weights for a trained model, but the
*explainability surface* is the part the Department needs, and it is real here.

---

## Prerequisites

- **Node.js ≥ 18** (developed/tested on Node 20+; Node 26 works too)
- npm (ships with Node) — the repo uses **npm workspaces**

No database, no environment variables and no API keys are required.

## Install & run (one command each)

```bash
# from the project root
npm install        # installs both workspaces (server + client)
npm run dev        # starts the API (:4000) and the web app (:5173) together
```

Then open **http://localhost:5173**.

- API:  http://localhost:4000  (e.g. http://localhost:4000/api/summary)
- Web:  http://localhost:5173  (Vite also proxies `/api` → `:4000`)

The case state is held in memory and **resets on server restart** — that is
expected for the demo. All data is regenerated identically on every boot.

Other scripts:

```bash
npm run typecheck   # strict TypeScript check, both workspaces
npm run build       # production build of the client (+ server typecheck)
```

---

## 5-step demo walkthrough (the pitch flow)

> The same five steps are available in-app via the **"Demo Walkthrough"** button
> in the top bar, so the presenter never gets lost on stage.

1. **Open the Command Dashboard** (`/`). Note the headline **"Revenue at Risk
   Identified" (~₹309 Cr)**, the sector-risk and risk-distribution charts, the
   live alerts feed, and the **Top-5 high-risk entities** table.
2. **Click the #1 firm — *Shivalik Transformers*, Sitarganj (~₹145 Cr).** On the
   360° profile, walk through the **explainable AI risk factors** and the
   **GSTR-1 vs GSTR-3B mismatch** chart — show *why* the model scored it.
3. **Open the Fraud Network Graph** (`/network`). It loads focused on the
   **Sitarganj/Kashipur circular-trading ring** — point out the **closed loop**
   and click a **red (suspicious) edge** to show the fake-ITC circulation.
4. **Inspect the missing-middle case — *Ganga Electricals*, Haridwar SIDCUL
   (~₹14 Cr).** Show **ITC claimed with no upstream GSTR-1 source** — the credit
   has no origin.
5. **Go to the Investigation Worklist** (`/cases`). **Assign** a case to an
   officer and **advance its status** live — the board updates in real time.

---

## Architecture

```
UK-TRIScan/
├── package.json          # npm workspaces + concurrently (runs both apps)
├── tsconfig.base.json    # shared strict TS config
├── shared/
│   └── types.ts          # single source of truth for all API data shapes
├── server/               # Node + Express + TypeScript (tsx), port 4000
│   └── src/
│       ├── index.ts      # express app, CORS, routes, error handling
│       ├── routes.ts     # REST endpoints (/api/...)
│       ├── store.ts      # in-memory data surface (build-once at boot)
│       └── data/         # seeded generator, risk engine, network, cases, alerts
└── client/               # Vite + React + TypeScript + Tailwind, port 5173
    └── src/
        ├── lib/          # api client, Indian formatting, theme, hooks
        ├── components/   # AppShell, TopBar, Sidebar, cards, badges, gauge, ...
        └── pages/        # Dashboard, TaxpayerExplorer, EntityProfile,
                          # NetworkGraph, Worklist
```

**Tech:** Vite + React + TypeScript (strict) + Tailwind CSS + Recharts +
react-force-graph-2d + lucide-react + react-router-dom on the client; Node +
Express + TypeScript on the server; data shared via `/shared/types.ts`.

---

## Synthetic data disclaimer

All taxpayers, GSTINs, PANs, trade names, directors, officers, addresses,
amounts, filings, e-way bills, relationships, alerts and investigation cases in
UK-TRIScan are **entirely fictitious and generated by a seeded random process**
for the sole purpose of demonstrating the product's analytics. GSTINs follow the
Uttarakhand (state code `05`) format and even carry a valid GSTN mod-36 check
digit, but their embedded PAN block is fabricated, so they **correspond to no
real registration.** Any resemblance to a real taxpayer, firm
or person is coincidental. This software performs **no real tax assessment** and
must not be used for any actual compliance, enforcement or revenue decision.
