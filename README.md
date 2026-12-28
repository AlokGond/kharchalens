# 🔍 KharchaLens — Privacy-First Personal Finance Analyzer for UPI-Era India

**Live demo:** https://alokgond.github.io/kharchalens/

Paste your UPI/bank SMS or upload a CSV, and KharchaLens shows you where your money actually goes — categories, budgets, trends, top merchants, and whether your savings goal is on track. **Nothing ever leaves your browser.**

## The problem

UPI made spending invisible. A ₹180 cab, a ₹420 biryani, a ₹299 recharge — each tap is frictionless, and at month-end most people genuinely cannot say where the money went. The usual fix, a finance app, comes with a trade: sign up, link your bank or grant SMS access, and hand a company a complete map of your financial life in exchange for a pie chart.

KharchaLens takes the opposite trade. You paste only the lines you choose, analysis happens entirely on your device, and there is no account, no server, and no tracking to leak or sell.

## Privacy-first design

- **No backend, no APIs, no keys** — the app is static files; parsing, categorization and charts all run locally.
- **All data stays in `localStorage`** on your device: transactions, budgets, and your savings goal.
- **No analytics and no tracking.** The only third-party request is the Google Fonts stylesheet (Space Grotesk + IBM Plex Sans); no transaction data is ever sent anywhere, and the page falls back to system fonts offline.
- **One-click exit:** “Clear all data” wipes everything; “Export categorized CSV” lets you take your data with you.
- The categorization engine is transparent — every transaction shows the keyword that matched and a confidence score, and you can override any category.

## Features

- **Flexible input**
  - Paste bank/UPI SMS lines (`Rs.420 debited from a/c XX1234 on 03-11-26 to VPA zomato@paytm…`)
  - Paste simple lines (`250 Zomato`, `-180 Uber cab`, `+5000 freelance payment received`)
  - Upload CSV (`date,description,amount`; header optional, debit/credit columns, ₹ symbols, Indian commas, and DD-MM-YYYY dates all tolerated)
  - One-click sample data: 67 realistic transactions across Nov–Dec 2026
- **Auto-categorization** into Food, Travel, Recharge/Bills, Shopping, Groceries, Health, Entertainment, Education, Income, and Other — keyword rules tuned for Indian merchants (Zomato, Blinkit, IRCTC, Jio, DMart…) with matched-keyword + confidence display and per-transaction manual override
- **Dashboard** — total income, total expense, net savings, savings rate, biggest expense
- **Hand-rolled SVG charts** (zero chart libraries): category donut with legend, monthly income-vs-expense trend, top-merchants list
- **Category budgets** — editable limits, progress bars, 80% warnings and over-budget alerts, persisted locally
- **Savings goal tracker** — target + amount saved, with projected completion date from your average monthly savings
- **Indian formatting** throughout (₹, lakh-style digit grouping: ₹12,34,567)
- **Ledger-style light UI** (see Design below), responsive down to small phones with no horizontal scrolling

## Tech stack

| Layer | Choice |
|---|---|
| Markup / styling | Semantic HTML5, modern CSS (custom properties, 12-column responsive grid, Space Grotesk + IBM Plex Sans) |
| Logic | Vanilla JavaScript (ES modules) — no framework, no build step |
| Charts | Hand-rolled SVG (donut via `stroke-dasharray`, grouped bar trend) |
| Storage | Browser `localStorage` only |
| Tests | Node.js built-in test runner (`node:test`) |
| Hosting | GitHub Pages (static) |

## Architecture

```
kharchalens/
├── index.html          # Page structure and UI regions
├── css/
│   └── styles.css      # Ledger/statement theme, responsive layout
├── js/
│   ├── logic.mjs       # Pure logic: SMS/CSV parsers, categorizer,
│   │                   #   aggregation, budget checks, goal projection,
│   │                   #   ₹ formatting, CSV export — no DOM, no storage
│   ├── sample-data.js  # 67 sample transactions + sample SMS text
│   └── app.js          # DOM rendering, SVG charts, localStorage wiring
├── tests/
│   └── logic.test.mjs  # 19 tests over the pure logic layer
└── package.json        # Convenience scripts only (test / start)
```

The key design decision is the split between `logic.mjs` (pure, testable, environment-agnostic) and `app.js` (browser-only rendering and persistence). The same parser/categorizer code that runs in the page is imported directly by the Node test suite — no mocks, no duplication.

## Design

KharchaLens is styled as **a personal ledger / bank statement reimagined** — the thing UPI replaced, rebuilt to be readable. Light, precise and trustworthy rather than a generic finance dashboard: no gradients, no glassmorphism, no emoji icons (one inline-SVG stroke style throughout).

- **Palette:** paper `#f4f6f2`, sheet white, ink navy `#16233d` for text, money green `#0c6b45` as the primary (income, actions, progress), ink navy again for expense so charts never rely on a red/green pair alone, warm amber `#b45309` reserved for nearing a budget limit, and red `#b42318` reserved for over-budget/destructive states. Category colours differ in lightness as well as hue and are always paired with legend labels.
- **Typography:** Space Grotesk for display and money figures, IBM Plex Sans for body text, both with system fallbacks. `tabular-nums` everywhere money appears, so statement columns line up; a clear scale runs from the statement balance down to helper text.
- **Signature element:** the statement itself. The summary is one perforated sheet — a punched tear line across the top, net savings set large as the *balance carried forward*, income/expense/savings-rate as dashed ledger lines that reconcile with it. The paste box is ruled like ledger paper, transaction rows are dashed statement entries with category chips and confidence badges, and sections are separated by dashed perforations rather than identical floating cards.
- **Principles:** hierarchy from size, spacing (4/8pt rhythm) and contrast, not decoration; visible labels and helper text on every field, status announced via `aria-live`, empty states that invite the next action; 44px touch targets, visible focus rings, ≥4.5:1 text contrast, `prefers-reduced-motion` respected, transform/opacity micro-transitions only; donut with centre total + labelled legend, trend bars with direct value labels and a legend; stacked statement entries on phones so nothing scrolls sideways.
- **Skills applied:** Anthropic `frontend-design` (subject-grounded identity, one memorable element, anti-template checks), Impeccable `craft-floor` (contrast/state/spacing floor; no gradient text, glass, eyebrow kickers or hero-metric template), UI/UX Pro Max quick reference (accessibility, touch, layout, typography, forms and chart rules), and Taste Skill (dashboard starts inside the task, plain language, no decorative chrome).

## Run locally

```bash
git clone https://github.com/alokgond/kharchalens.git
cd kharchalens
python3 -m http.server 8000
# open http://localhost:8000
```

> Serve it over HTTP rather than opening `index.html` as a `file://` URL — browsers block ES-module imports from `file://`.

## Tests

```bash
npm test                      # or: node --test
# 19 tests: SMS parsing, simple-line parsing, CSV tolerance
# (headers, debit/credit columns, ₹/commas, quoted fields),
# categorization rules + confidence, aggregation totals,
# budget statuses, goal projection, Indian ₹ formatting,
# and CSV export → import round-trip.
```

## Roadmap

- [ ] Recurring-expense detection (rent, subscriptions) with “fixed vs variable” split
- [ ] Month-over-month comparison view and per-category trend sparklines
- [ ] Learn from manual overrides (remember a merchant's corrected category)
- [ ] Import parsers for common bank-statement PDF text and Google Pay / PhonePe history exports
- [ ] Optional encrypted export/import for moving data between devices
- [ ] PWA install + offline support

## License

MIT © 2026 Alok Kumar Gond — see [LICENSE](LICENSE).
