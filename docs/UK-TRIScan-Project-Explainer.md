# UK-TRIScan — Project Explainer

*A plain-English guide to what this project is, the problem it solves, and how it
works — written so you can confidently explain it to anyone, technical or not.*

> **UK-TRIScan** = **U**ttara**K**hand **T**ax **R**evenue **I**ntelligence **Scan**
> A demonstration dashboard for the **Government of Uttarakhand · State Tax
> Department (SGST)** that uses an AI-style risk model to catch fake-ITC (Input
> Tax Credit) fraud and recover lost GST revenue.

---

## 1. The one-line pitch

> **UK-TRIScan reads the tax-filing behaviour of every registered business in the
> state, scores each one for fraud risk, and shows officers — on a single screen —
> exactly which firms are stealing tax, how much, and why.**

---

## 2. Explain it like I'm five

Imagine the state runs a giant marketplace. Every shop is supposed to:
1. **Report what it sold** (and how much tax it therefore owes), and
2. **Actually pay that tax.**

Some dishonest shops cheat by **claiming refunds/credits for purchases they never
really made** — using fake bills from fake suppliers. The money the government
should have collected quietly disappears.

The problem: there are **thousands of shops** and **millions of bills**. A human
officer cannot read them all to spot the cheats.

**UK-TRIScan is the smart assistant that reads everything for them.** It looks at
each business's behaviour, gives it a **risk score out of 100**, and puts the
worst offenders at the top of a clean dashboard — with a plain-English
explanation of *why* each one looks suspicious. Officers then spend their time
investigating the firms that actually matter, instead of guessing.

---

## 3. The problem (what's broken today)

### What is "fake ITC" fraud?

Under GST, when a business buys materials, it pays tax to its supplier. It can
later **claim that tax back as "Input Tax Credit" (ITC)** to reduce the tax it
owes on its own sales. This is correct and intended — you should only be taxed on
the *value you add*.

**The scam:** a business claims ITC on **purchases that never happened.** It uses
**fake invoices** from **shell companies** (paper firms with no real activity).
The credit it claims has **no real tax sitting behind it** — so when the business
uses that credit to avoid paying its own tax, **the government simply loses that
money.**

### Why it's so hard to catch

- **Scale:** a state has tens of thousands of registered firms and a huge volume
  of monthly filings. Manual review can only sample a tiny fraction.
- **It hides in the data:** the fraud only shows up when you **cross-check
  multiple filings against each other** — e.g. "this firm claims credit from a
  supplier who never reported the matching sale." No single document looks wrong
  on its own.
- **It's networked:** the worst fraud is organised — rings of shell firms passing
  fake bills around in circles. You can only see it if you map the
  **relationships between firms**, not just look at firms one at a time.
- **Officers are stretched:** without prioritisation, investigators waste effort
  on low-value leads and miss the big ones.

### The cost

Fake-ITC and circular-trading fraud drains **hundreds of crores** of legitimate
tax revenue from states every year — money that should fund public services.

---

## 4. The solution (what UK-TRIScan does)

UK-TRIScan turns the state's filing data into **prioritised, explained,
actionable intelligence.** It does four things:

| Step | What it does | Why it matters |
|------|--------------|----------------|
| **1. Ingest** | Pulls each firm's filing behaviour (sales returns, tax paid, ITC claimed, goods movement, who they trade with). | One place, all the signals. |
| **2. Score** | Runs a transparent **risk model** that gives every firm a 0–100 score from named, weighted red-flag rules. | Turns raw data into a ranked watch-list. |
| **3. Explain** | For every score, shows **exactly which rules fired and why** (in rupees and plain English). | Officers trust it and can act on it in court. |
| **4. Act** | Surfaces the worst firms and fraud rings on dashboards, and lets officers **open and manage investigation cases**. | Converts insight into recovered revenue. |

**The result:** an officer opens one screen and immediately sees *"₹309 crore of
revenue is at risk; here are the top 5 firms; here's a fraud ring; here's exactly
why each is flagged."*

---

## 5. How it works, end to end (in plain English)

```mermaid
flowchart LR
    A[Firm filing data<br/>sales, tax paid, ITC,<br/>e-way bills, relationships] --> B[Risk Engine<br/>weighted red-flag rules]
    B --> C[Risk score 0–100<br/>+ reasons for each firm]
    C --> D[Dashboards & Network Graph]
    C --> E[Investigation Worklist]
    D --> F((Officer decides))
    E --> F
    F --> G[Case opened →<br/>revenue recovered]
```

1. **Data comes in.** For each firm we have 12 months of: declared sales
   (GSTR‑1), tax actually paid (GSTR‑3B), credit claimed (ITC), how much of that
   credit is backed by a real supplier filing, goods-movement records (e‑way
   bills), and the firm's **relationships** to other firms (who supplies whom,
   shared addresses, shared directors).

2. **The risk engine examines each firm.** It checks a set of fraud "red-flag"
   rules. Each rule that fires adds points to the score and records a
   **human-readable reason.** (Details in §9.)

3. **Every firm gets a score and a tier** — **High**, **Medium**, or **Low** —
   plus a list of the exact reasons behind it.

4. **The dashboards present it.** Officers see the big numbers, the worst firms,
   the fraud network, and a feed of fresh alerts.

5. **Officers act.** They open an investigation case, assign it to a field
   officer, and advance it through the workflow — all tracked in the app.

---

## 6. What you actually see — the 5 screens

| Screen | What it shows | The business value |
|--------|---------------|--------------------|
| **1. Command Dashboard** | Headline numbers (registered firms, high-risk count, **revenue at risk**, recovered-to-date, active cases), 12-month trend, sector breakdown, live alerts, and the **Top-5 high-risk firms.** | The "war room" view — leadership sees the whole picture in 10 seconds. |
| **2. Taxpayer Explorer** | A searchable, filterable, sortable list of **every** firm with colour-coded risk badges, sector, location, commodity, and status. | Lets officers triage and find any firm fast. |
| **3. Entity 360° Profile** | Everything about one firm: its GST registration details, 12-month filing charts, the ITC "no real source" red flag, the **explainable risk breakdown**, its network of linked firms, and a plain-English case summary. | The investigator's dossier — the evidence, explained. |
| **4. Fraud Network Graph** | An interactive map of how firms connect. It opens **focused on a circular-trading ring** so the closed loop is instantly visible; suspicious links are red. | Exposes *organised* fraud that single-firm views can't. |
| **5. Investigation Worklist** | A case-management board. Officers **assign** cases to staff and **advance** their status (New → Assigned → Under Investigation → Recovered → Closed). | Turns intelligence into managed, trackable enforcement. |

---

## 7. The three "smoking gun" cases built into the demo

To prove the intelligence is real, the demo data deliberately contains three
classic fraud patterns that the system catches correctly:

1. **The circular-trading ring (Sitarganj/Kashipur).** Six shell firms invoice
   each other in a **closed loop** (A→B→C→D→E→F→A), passing fake credit around to
   inflate turnover and manufacture ITC — with a **shared office address and a
   shared director.** On the network graph, the loop is unmistakable.

2. **The "missing middle" — Ganga Electricals (~₹14 crore).** A Haridwar firm
   claims large credit from suppliers **who never filed any sales returns.** The
   credit has **no upstream source** — a textbook fake-invoice signature.

3. **The biggest red flag — Shivalik Transformers (~₹145 crore).** A large
   Sitarganj manufacturer with a massive gap between tax it *declared* and tax it
   *paid*, plus unverifiable credit. It sits at **#1** on the risk list.

Around these, ~10–15 **medium-risk** firms show subtler anomalies, and ~190 firms
are **clean** — because a credible system **must not flag everyone.**

---

## 8. The business side

### Who benefits and how

- **The Commissioner / leadership:** a single, credible view of revenue leakage
  and enforcement performance — *"how much is at risk, how much have we
  recovered, where should we focus."*
- **Investigation officers:** a ranked, pre-explained worklist instead of a
  haystack — they spend time on cases that pay off.
- **The state treasury:** faster identification → faster recovery → more revenue
  for public services.
- **Honest businesses:** a level playing field; cheats lose their unfair price
  advantage.

### The value proposition in one breath

> **More recovered revenue, with fewer officer-hours, and with evidence you can
> defend** — because every flag is explained, in rupees, by name.

### Why "explainable" is the killer feature

A black-box "AI says this firm is bad" is **useless in enforcement** — you can't
issue a notice or defend it on appeal. UK-TRIScan shows the **exact rules and
amounts** behind every score (e.g. *"₹14 Cr of ITC with no upstream return: +25
points"*). That makes the output **legally actionable**, not just interesting.

### Impact framing for the pitch

- Out of ~220 firms in the demo, the system isolates **~20 high-risk** entities
  carrying **~₹309 crore of revenue at risk** — meaning officers can ignore ~90%
  of firms and focus on the 9% that matter.
- The same engine scales to the **full state register** with no change in
  approach — just more data.

---

## 9. The technical side

### Architecture at a glance

```mermaid
flowchart TB
    subgraph Client [Client · React + TypeScript + Tailwind · port 5173]
      UI[5 screens: Dashboard, Explorer,<br/>Profile, Network, Worklist]
    end
    subgraph Server [Server · Node + Express + TypeScript · port 4000]
      API[REST API /api/*]
      ENG[Risk Engine<br/>+ seeded data generator]
    end
    UI -- HTTP/JSON --> API
    API --> ENG
    SH[(shared/types.ts<br/>one shared data contract)]
    Client -. types .- SH
    Server -. types .- SH
```

- **Two parts, one repo:** a **`/client`** (the web app you see) and a
  **`/server`** (the brain that holds the data and the risk model). They talk
  over a simple **REST API** (the client asks `/api/summary`, the server answers
  with JSON).
- **One shared "contract"** (`shared/types.ts`) defines the exact shape of every
  piece of data, so the front-end and back-end can never drift out of sync.

### The tech stack (and why)

| Layer | Technology | Why it was chosen |
|-------|-----------|-------------------|
| Front-end | **React + TypeScript + Vite + Tailwind CSS** | Fast, modern, type-safe UI; government-grade look with minimal effort. |
| Charts | **Recharts** | Clean, standard data-visualisation. |
| Network graph | **react-force-graph-2d** | Interactive, physics-based relationship mapping — the showpiece. |
| Back-end | **Node + Express + TypeScript** | Lightweight REST API; same language as the front-end (one skill set). |
| Data | **In-memory, seeded synthetic data** | No database needed for a demo; identical on every run. |

### How the "AI risk model" actually works

This is the question technical staff will ask, so be precise and honest:

> The risk score is produced by a **transparent, rule-based engine** — *not* a
> trained machine-learning model. It is **presented** as an AI/ML risk model
> because that is the production destination, but in the demo it is a clear,
> auditable set of weighted rules. **This is a feature, not a limitation:** every
> point of every score is explainable.

The engine sums **weighted red-flag rules**, clamps the total to 0–100, and tags
each firm **High (≥70) / Medium (40–69) / Low (<40)**:

| Rule | What it detects | Weight |
|------|-----------------|:------:|
| ITC with no upstream return | Credit claimed from suppliers who never reported the sale | **+25** |
| GSTR‑1 vs GSTR‑3B mismatch | Declared more sales tax than was actually paid | **+22** |
| Circular linkage | Part of a closed trading loop | **+20** |
| Non-filer for ≥ 2 periods | Stopped filing returns | **+15** |
| Registration < 6 months + high turnover | New firm, suspiciously large activity | **+12** |
| Shared address / PAN cluster | Multiple firms sharing premises or directors | **+10** |
| Sudden turnover spike | Activity jumps with no explanation | **+9** |
| E‑way bills without returns | Goods moved but no tax return filed | **+8** |
| Dormant-then-active | Quiet firm suddenly springs to life | **+7** |

Each rule that fires also stores a **firm-specific sentence** citing the actual
month and rupee amount — that's what powers the explainability.

### Two engineering details worth mentioning

1. **Deterministic data.** The 220 synthetic firms are generated from a **fixed
   random seed**, so the demo is **byte-for-byte identical every time it runs** —
   no surprises on stage. The financial figures are **internally consistent**:
   the dashboard's "revenue at risk" headline **exactly equals** the sum of every
   flagged firm's exposure (and the 12-month trend sums to the same total).

2. **Authentic GST detail.** Firms carry **format-valid GSTINs** (with the real
   GST checksum digit, though the PAN block is fabricated so they're clearly
   fake), **HSN/SAC commodity codes** with statutory tax rates, **State + Centre
   jurisdictions**, constitution of business, and **registration status**
   (Active / Suspended / Cancelled) — so each profile reads like a genuine GST
   portal record.

---

## 10. Important: this is a demo, not production

Be upfront about this — it strengthens credibility.

| | **This demo** | **A production deployment would add** |
|---|---|---|
| Data | ~220 **synthetic** firms, in memory | The **real state GST register** via secure GSTN/back-office feeds |
| Model | Transparent **rule engine** | A **trained ML model** layered on the same explainable factors |
| Scale | Single process | Database + scalable services for the full register |
| Security | None (open demo) | Authentication, role-based access, audit logs, encryption |
| Integration | Standalone | Links to notices (ASMT‑10), DRC workflows, recovery systems |

**The demo proves the concept and the user experience.** The intelligence
approach, the explainability, and the workflow are all real and carry straight
into production.

---

## 11. Glossary (GST terms in plain English)

| Term | Plain meaning |
|------|---------------|
| **GST** | Goods & Services Tax — India's main indirect tax on sales of goods/services. |
| **SGST** | The **State** share of GST, administered here by the Uttarakhand State Tax Department. |
| **ITC (Input Tax Credit)** | Tax you paid on your purchases, which you can subtract from the tax you owe on your sales. |
| **Fake ITC** | Claiming that credit on **purchases that never happened**, using fake invoices. |
| **GSTR‑1** | Monthly return where a firm **declares its sales** (and the tax it therefore owes). |
| **GSTR‑3B** | Monthly return where a firm **actually pays** its tax. A gap vs GSTR‑1 = under-payment. |
| **E‑way bill** | An electronic permit to **move goods** above a value threshold — proof goods physically moved. |
| **GSTIN** | The 15-character GST registration ID. First two digits = state (**05 = Uttarakhand**). |
| **HSN / SAC** | Standard codes classifying **goods (HSN)** and **services (SAC)** for tax. |
| **Circular trading** | Shell firms invoicing each other **in a loop** to fake activity and credit. |
| **Missing middle / missing trader** | A supplier issues bills (so the buyer claims credit) but **never pays tax and vanishes.** |

---

## 12. Anticipated questions (and crisp answers)

**"Is this real AI?"**
The scoring is a **transparent rule engine** today, deliberately, so every flag
is explainable and defensible. The architecture is built to drop a trained ML
model on top of the same explainable factors in production.

**"Where does the data come from?"**
In the demo it's **synthetic and seeded** (identical every run, no real taxpayer
data). In production it connects to the **real GST register**.

**"How do we know it's not just flagging everyone?"**
It isn't — ~190 of 220 firms are deliberately **clean**. Credibility comes from a
**realistic signal-to-noise ratio.**

**"Can an officer defend a flag on appeal?"**
Yes — that's the point. Each score breaks down into **named rules with exact
amounts and months.** It reads like the basis for a scrutiny notice.

**"How does it catch organised fraud, not just bad individuals?"**
The **network graph** maps relationships and surfaces **circular-trading rings,
shared addresses, and shared directors** — patterns invisible firm-by-firm.

**"How hard is it to run?"**
Two commands: `npm install`, then `npm run dev`. It boots the API and the web app
together. No database, no keys, no internet.

---

## 13. The 90-second demo script (so you can present it live)

1. **Open the Command Dashboard.** *"This is the whole state at a glance —
   ~₹309 crore of revenue at risk, and here are the top 5 firms."*
2. **Click #1, Shivalik Transformers (~₹145 Cr).** *"The model scored it 89/100.
   Here's exactly why — a huge gap between tax declared and tax paid, and credit
   with no real source. Every point is explained."*
3. **Open the Fraud Network Graph.** *"Now organised fraud — watch this ring of
   six shell firms in Sitarganj form a closed loop. The red links are the fake
   circular invoices."*
4. **Show Ganga Electricals (~₹14 Cr).** *"Classic 'missing middle' — it claims
   credit from suppliers who never filed a single return. The credit is fictional."*
5. **Go to the Investigation Worklist.** *"And it's not just analysis — I assign
   this case to an officer and advance it to 'Under Investigation', live."*

> Tip: the app has a built-in **"Demo Walkthrough"** button (top-right) that lists
> these exact five steps, so you never lose your place on stage.

---

*All data in UK-TRIScan is synthetic and generated for demonstration only. It uses
no database, no real GSTN data, and makes no external calls. Nothing here
represents a real taxpayer, firm, or tax position.*
