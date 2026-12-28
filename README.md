# 🔍 KharchaLens — Privacy-First Personal Finance Analyzer for UPI-Era India

**Live demo:** https://alokgond.github.io/kharchalens/

Paste your UPI/bank SMS or upload a CSV, and KharchaLens shows you where your money actually goes — categories, budgets, trends, top merchants, and whether your savings goal is on track. **Nothing ever leaves your browser.**

## The problem

UPI made spending invisible. A ₹180 cab, a ₹420 biryani, a ₹299 recharge — each tap is frictionless, and at month-end most people genuinely cannot say where the money went. The usual fix, a finance app, comes with a trade: sign up, link your bank or grant SMS access, and hand a company a complete map of your financial life in exchange for a pie chart.

KharchaLens takes the opposite trade. You paste only the lines you choose, analysis happens entirely on your device, and there is no account, no server, and no tracking to leak or sell.

## Privacy-first design

- **No backend, no APIs, no keys, no CDN** — the page is fully self-contained static files.
- **All data stays in `localStorage`** on your device: transactions, budgets, and your savings goal.
- **No analytics, no fonts, no third-party requests** of any kind.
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
- **Glassmorphism dark UI**, responsive and mobile-friendly

## Tech stack

| Layer | Choice |
|---|---|
| Markup / styling | Semantic HTML5, modern CSS (glassmorphism, CSS custom properties, responsive grid) |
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
│   └── styles.css      # Glassmorphism dark theme, responsive layout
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
