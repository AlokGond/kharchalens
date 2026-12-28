// KharchaLens — pure logic: parsing, categorization, aggregation, budgets.
// No DOM, no storage, no network. Importable from the browser and from Node tests.

export const CATEGORIES = [
  'Food', 'Travel', 'Recharge/Bills', 'Shopping', 'Groceries',
  'Health', 'Entertainment', 'Education', 'Income', 'Other',
];

export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c !== 'Income');

// Keyword rules. Order matters only for ties; longer / more specific
// keyword matches win (see categorize). `strong` = well-known merchant.
const RULES = [
  { category: 'Income', strong: ['salary', 'stipend', 'cashback', 'refund', 'interest credited', 'bonus', 'payment received', 'received from', 'credited from', 'freelance payment', 'dividend'],
    weak: ['credited', 'income', 'payout'] },
  { category: 'Food', strong: ['zomato', 'swiggy', 'dominos', "domino's", 'mcdonald', 'kfc', 'pizza hut', 'burger king', 'biryani', 'haldiram', 'barbeque nation'],
    weak: ['restaurant', 'cafe', 'dhaba', 'pizza', 'burger', 'chai', 'coffee', 'food', 'lunch', 'dinner', 'breakfast', 'snacks', 'tea stall', 'canteen', 'bakery', 'samosa', 'momos'] },
  { category: 'Groceries', strong: ['bigbasket', 'blinkit', 'zepto', 'dmart', 'd-mart', 'jiomart', 'instamart', 'grofers'],
    weak: ['kirana', 'grocery', 'groceries', 'supermarket', 'sabzi', 'vegetables', 'milk', 'atta', 'rice', 'dal', 'provision store', 'general store'] },
  { category: 'Travel', strong: ['uber', 'ola', 'rapido', 'irctc', 'redbus', 'indigo', 'air india', 'makemytrip', 'goibibo', 'yatra', 'ixigo'],
    weak: ['metro', 'railway', 'train ticket', 'flight', 'petrol', 'diesel', 'fuel', 'cab', 'auto rickshaw', 'bus ticket', 'toll', 'parking', 'travel'] },
  { category: 'Recharge/Bills', strong: ['jio recharge', 'airtel', 'vodafone', 'bsnl', 'tata sky', 'dish tv', 'bescom', 'torrent power'],
    weak: ['recharge', 'electricity', 'electric bill', 'water bill', 'gas bill', 'broadband', 'wifi', 'dth', 'postpaid', 'prepaid', 'mobile bill', 'utility bill', 'lpg', 'house rent', 'rent transfer', 'landlord'] },
  { category: 'Shopping', strong: ['amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'nykaa', 'snapdeal', 'croma', 'reliance digital', 'tatacliq'],
    weak: ['shopping', 'mall', 'shoes', 'clothes', 'shirt', 'jeans', 'kurta', 'saree', 'electronics', 'headphones', 'watch'] },
  { category: 'Health', strong: ['apollo pharmacy', 'pharmeasy', 'netmeds', '1mg', 'practo', 'cult.fit', 'cultfit'],
    weak: ['pharmacy', 'hospital', 'clinic', 'doctor', 'medicine', 'medical', 'dentist', 'gym', 'health', 'lab test', 'diagnostic'] },
  { category: 'Entertainment', strong: ['netflix', 'hotstar', 'prime video', 'spotify', 'bookmyshow', 'pvr', 'inox', 'youtube premium', 'steam', 'jiocinema', 'zee5', 'sonyliv'],
    weak: ['movie', 'cinema', 'game', 'gaming', 'concert', 'subscription'] },
  { category: 'Education', strong: ['udemy', 'coursera', 'unacademy', 'byju', 'vedantu', 'physics wallah', 'pw ', 'Scaler'.toLowerCase(), 'upgrad'],
    weak: ['course', 'tuition', 'college', 'school fees', 'exam fee', 'books', 'book store', 'stationery', 'education', 'coaching', 'fees'] },
];

/**
 * Categorize a description.
 * @returns {{category:string, confidence:number, matchedKeyword:string|null}}
 * confidence: 0.95 strong merchant, 0.8 weak keyword, 0.3 fallback Other.
 */
export function categorize(description = '') {
  const text = ` ${String(description).toLowerCase()} `;
  let best = null;
  for (const rule of RULES) {
    for (const [keywords, confidence] of [[rule.strong, 0.95], [rule.weak, 0.8]]) {
      for (const kw of keywords) {
        if (text.includes(kw)) {
          // Prefer higher confidence, then longer (more specific) keyword.
          const score = confidence * 1000 + kw.length;
          if (!best || score > best.score) {
            best = { category: rule.category, confidence, matchedKeyword: kw.trim(), score };
          }
        }
      }
    }
  }
  if (!best) return { category: 'Other', confidence: 0.3, matchedKeyword: null };
  const { score, ...result } = best;
  return result;
}

// ---------- date helpers ----------
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function iso(y, m, d) {
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function parseDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  let m;
  // 2026-11-12 / 2026/11/12
  if ((m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
  // 12-11-2026, 12/11/26, 12.11.2026  (Indian order: DD-MM-YYYY)
  if ((m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    let y = +m[3]; if (y < 100) y += 2000;
    return iso(y, +m[2], +m[1]);
  }
  // 12 Nov 2026 / 12-Nov-26 / Nov 12, 2026
  if ((m = s.match(/(\d{1,2})[\s-]([A-Za-z]{3,9})[\s,-]+(\d{2,4})/))) {
    let y = +m[3]; if (y < 100) y += 2000;
    return iso(y, MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]);
  }
  if ((m = s.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/))) {
    return iso(+m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]);
  }
  return null;
}

function todayISO(now = new Date()) {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

let idCounter = 0;
function makeId(seed = '') {
  idCounter += 1;
  return `tx-${Date.now().toString(36)}-${idCounter}-${String(seed).length}`;
}

export function makeTransaction({ date, description, amount }) {
  const desc = String(description || 'Transaction').trim().replace(/\s+/g, ' ') || 'Transaction';
  const signed = Math.round(Number(amount) * 100) / 100;
  const { category, confidence, matchedKeyword } = categorize(desc);
  // A clearly-income description with a positive amount stays Income;
  // a positive amount categorized as an expense category is kept as-is
  // (e.g. a refund from Zomato) — aggregation treats sign as truth.
  return {
    id: makeId(desc),
    date: parseDate(date) || (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayISO()),
    description: desc,
    amount: signed,
    category: signed > 0 && category === 'Other' ? 'Income' : category,
    confidence,
    matchedKeyword,
  };
}

// ---------- free-text / SMS parsing ----------
const AMOUNT_RE = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i;

function cleanDescription(line, amountText) {
  let s = line;
  // Strip common SMS boilerplate, keep the merchant-ish remainder.
  s = s
    .replace(/(?:rs\.?|inr|₹)\s*[0-9][0-9,]*(?:\.\d{1,2})?/gi, ' ')
    .replace(/\b(debited|credited|debit|credit)\b/gi, ' ')
    .replace(/\bfrom\s+a\/c\s*\S+/gi, ' ')
    .replace(/\bto\s+a\/c\s*\S+/gi, ' ')
    .replace(/\ba\/c\s*(?:xx+)?\d*/gi, ' ')
    .replace(/\baccount\s*(?:xx+)?\d*/gi, ' ')
    .replace(/\b(?:upi\s*ref(?:erence)?(?:\s*no\.?)?|ref\s*no\.?|txn\s*id|transaction\s*id)\s*[:#]?\s*\S+/gi, ' ')
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, ' ')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[\s-][A-Za-z]{3,9}[\s,-]+\d{2,4}\b/g, ' ')
    .replace(/\bon\b/gi, ' ')
    .replace(/\byour\b/gi, ' ')
    .replace(/\bhas been\b/gi, ' ')
    .replace(/\bvia\s+upi\b/gi, ' ')
    .replace(/\bupi\b/gi, ' ')
    .replace(/\bvpa\b/gi, ' ')
    .replace(/@\w+/g, ' ')           // drop UPI handle domain: zomato@paytm -> zomato
    .replace(/[()[\]{}:;|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—\s]+|[-–—\s]+$/g, '')
    .trim();
  // Drop leading filler prepositions left behind.
  s = s.replace(/^(to|towards|from|at|for|by)\s+/i, '').trim();
  return s || 'Transaction';
}

/**
 * Parse pasted text, one transaction per line. Handles:
 *  - Bank/UPI SMS: "Rs.250 debited from a/c XX1234 on 12-11-26 to VPA zomato@paytm"
 *  - "INR 50,000 credited ... SALARY"
 *  - Simple: "250 Zomato", "Zomato 250", "-250 Swiggy", "+5000 freelance payment"
 * Returns { transactions, skipped } — skipped counts non-empty unparseable lines.
 */
export function parseTransactionText(text) {
  const transactions = [];
  let skipped = 0;
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const isCredit = /\b(credited|credit|received|refund|cashback|salary|stipend)\b/i.test(line) || /^\+\s*[\d₹]/.test(line);
    const isDebit = /\b(debited|debit|paid|sent|spent|purchase)\b/i.test(line) || /^-\s*[\d₹]/.test(line);
    const date = parseDate(line);

    let amount = null;
    const money = line.match(AMOUNT_RE);
    if (money) {
      amount = parseFloat(money[1].replace(/,/g, ''));
    } else {
      // Simple "amount description" / "description amount" lines.
      // Avoid grabbing a date fragment: strip dates first.
      const noDate = line
        .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
        .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, ' ');
      const nums = [...noDate.matchAll(/([+-]?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/g)];
      if (nums.length) {
        // Prefer a number at the start or end of the line.
        const first = nums[0]; const last = nums[nums.length - 1];
        const pick = (first.index <= 2) ? first : last;
        amount = parseFloat(pick[2].replace(/,/g, ''));
        if (pick[1] === '-') amount = -amount;
        if (pick[1] === '+') amount = Math.abs(amount);
      }
    }
    if (amount === null || !Number.isFinite(amount) || amount === 0) { skipped += 1; continue; }

    // Sign: explicit +/- already applied for simple lines; SMS wording decides.
    if (money || (!isCredit && !isDebit && amount > 0 && categorize(line).category !== 'Income')) {
      if (isCredit && !isDebit) amount = Math.abs(amount);
      else if (isDebit || money) amount = -Math.abs(amount);
    }
    if (!money && amount > 0 && !isCredit && categorize(line).category !== 'Income' && !/^\+\s*[\d₹]/.test(line)) {
      amount = -amount; // bare "250 Zomato" is an expense
    }

    let description = cleanDescription(line);
    if (!money) {
      description = description
        .replace(/^[+-]?\s*[0-9][0-9,]*(?:\.\d{1,2})?\s*[-–—:]?\s*/, '')
        .replace(/\s*[-–—:]?\s*[+-]?[0-9][0-9,]*(?:\.\d{1,2})?\s*$/, '')
        .trim() || description;
    }
    // Title-case-ish tidy for all-lowercase merchant handles.
    if (description === description.toLowerCase()) {
      description = description.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    transactions.push(makeTransaction({ date, description, amount }));
  }
  return { transactions, skipped };
}

// ---------- CSV parsing ----------
function splitCSVLine(line) {
  const cells = [];
  let cur = ''; let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { cells.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Tolerant CSV: header row optional. Recognizes date/description/amount
 * (also narration/particulars, debit/credit, dr/cr) in any order; without a
 * header assumes date,description,amount. Amounts may carry ₹, commas,
 * parentheses for negatives, or Dr/Cr suffixes.
 */
export function parseCSV(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { transactions: [], skipped: 0 };

  let cols = { date: 0, description: 1, amount: 2, debit: -1, credit: -1 };
  let start = 0;
  const header = splitCSVLine(lines[0]).map((h) => h.toLowerCase());
  const looksLikeHeader = header.some((h) => /date|desc|narration|particular|amount|debit|credit|merchant|category/.test(h));
  if (looksLikeHeader) {
    start = 1;
    cols = { date: -1, description: -1, amount: -1, debit: -1, credit: -1 };
    header.forEach((h, i) => {
      if (/date/.test(h) && cols.date < 0) cols.date = i;
      else if (/desc|narration|particular|merchant|details|name/.test(h) && cols.description < 0) cols.description = i;
      else if (/debit|withdrawal|\bdr\b/.test(h)) cols.debit = i;
      else if (/credit|deposit|\bcr\b/.test(h)) cols.credit = i;
      else if (/amount|value|amt/.test(h) && cols.amount < 0) cols.amount = i;
    });
    if (cols.description < 0) cols.description = header.findIndex((h) => !/date|amount|debit|credit/.test(h));
  }

  const parseAmt = (raw) => {
    if (raw === undefined || raw === null || raw === '') return null;
    let s = String(raw).trim();
    const negative = /^\(.*\)$/.test(s) || /\bdr\b/i.test(s) || s.startsWith('-');
    s = s.replace(/[₹,()\s]/g, '').replace(/^(rs\.?|inr)/i, '').replace(/(dr|cr)$/i, '');
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return null;
    return negative ? -Math.abs(n) : n;
  };

  const transactions = [];
  let skipped = 0;
  for (let i = start; i < lines.length; i += 1) {
    const cells = splitCSVLine(lines[i]);
    let amount = cols.amount >= 0 ? parseAmt(cells[cols.amount]) : null;
    if (amount === null && (cols.debit >= 0 || cols.credit >= 0)) {
      const dr = cols.debit >= 0 ? parseAmt(cells[cols.debit]) : null;
      const cr = cols.credit >= 0 ? parseAmt(cells[cols.credit]) : null;
      if (cr) amount = Math.abs(cr);
      else if (dr) amount = -Math.abs(dr);
    }
    const description = (cols.description >= 0 ? cells[cols.description] : '') || 'Transaction';
    if (amount === null || amount === 0) { skipped += 1; continue; }
    // Unsigned amount + income-looking description => income; unsigned
    // expense-looking rows from bank exports are expenses.
    if (amount > 0 && cols.debit < 0 && cols.credit < 0
        && categorize(description).category !== 'Income'
        && !/\b(credited|received|salary|refund)\b/i.test(description)) {
      // Heuristic guard: only flip when the CSV gives no sign at all AND
      // there is at least one explicitly signed row elsewhere is unknowable
      // here, so keep positive as income only for Income category; other
      // unsigned positives in a date,desc,amount file are treated as
      // expenses ONLY if description is a known expense merchant.
      if (categorize(description).confidence >= 0.8) amount = -amount;
    }
    transactions.push(makeTransaction({
      date: cols.date >= 0 ? cells[cols.date] : null,
      description,
      amount,
    }));
  }
  return { transactions, skipped };
}

// ---------- aggregation ----------
export function aggregate(transactions = []) {
  let totalIncome = 0; let totalExpense = 0;
  const byCategory = {};
  const byMonth = {};
  const merchantTotals = {};
  let biggestExpense = null;

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    const month = (tx.date || '').slice(0, 7) || 'unknown';
    if (!byMonth[month]) byMonth[month] = { month, income: 0, expense: 0, net: 0 };
    if (amt > 0) {
      totalIncome += amt;
      byMonth[month].income += amt;
    } else if (amt < 0) {
      const spend = -amt;
      totalExpense += spend;
      byMonth[month].expense += spend;
      byCategory[tx.category] = (byCategory[tx.category] || 0) + spend;
      const merchant = merchantName(tx.description);
      merchantTotals[merchant] = (merchantTotals[merchant] || 0) + spend;
      if (!biggestExpense || spend > -biggestExpense.amount) biggestExpense = tx;
    }
    byMonth[month].net = byMonth[month].income - byMonth[month].expense;
  }

  const netSavings = totalIncome - totalExpense;
  const monthlyTrend = Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month));
  const topMerchants = Object.entries(merchantTotals)
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
  const categoryBreakdown = Object.entries(byCategory)
    .map(([category, total]) => ({ category, total, share: totalExpense ? total / totalExpense : 0 }))
    .sort((a, b) => b.total - a.total);

  const monthsWithData = monthlyTrend.filter((m) => m.month !== 'unknown').length || 1;
  return {
    count: transactions.length,
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    netSavings: round2(netSavings),
    savingsRate: totalIncome > 0 ? netSavings / totalIncome : 0,
    byCategory,
    categoryBreakdown,
    monthlyTrend,
    topMerchants,
    biggestExpense,
    avgMonthlySavings: round2(netSavings / monthsWithData),
    monthsWithData,
  };
}

export function merchantName(description = '') {
  const cleaned = String(description)
    .replace(/\b(order|payment|paid|txn|upi|ref)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // First 2 words are usually the merchant ("Zomato Order" -> "Zomato").
  const words = cleaned.split(' ').filter(Boolean);
  if (!words.length) return 'Unknown';
  const known = ['zomato', 'swiggy', 'amazon', 'flipkart', 'uber', 'ola', 'rapido', 'blinkit', 'zepto', 'bigbasket', 'netflix', 'spotify', 'irctc', 'myntra', 'meesho', 'dmart', 'jio', 'airtel'];
  const first = words[0].toLowerCase();
  if (known.includes(first)) return words[0].replace(/\b\w/g, (c) => c.toUpperCase());
  return words.slice(0, 2).join(' ');
}

function round2(n) { return Math.round(n * 100) / 100; }

// ---------- budgets & goals ----------
/**
 * @param {Object} byCategory  category -> spent (positive)
 * @param {Object} budgets     category -> limit (positive, 0/absent = no limit)
 * @returns {Array<{category, spent, limit, remaining, pct, status}>}
 * status: 'ok' | 'warning' (>=80%) | 'over' (>100%) | 'none'
 */
export function checkBudgets(byCategory = {}, budgets = {}) {
  return EXPENSE_CATEGORIES.map((category) => {
    const spent = round2(byCategory[category] || 0);
    const limit = Number(budgets[category]) || 0;
    if (limit <= 0) return { category, spent, limit: 0, remaining: null, pct: null, status: 'none' };
    const pct = spent / limit;
    return {
      category,
      spent,
      limit,
      remaining: round2(limit - spent),
      pct,
      status: pct > 1 ? 'over' : pct >= 0.8 ? 'warning' : 'ok',
    };
  });
}

/**
 * Project when a savings goal completes at the current average monthly saving.
 * @returns {{remaining, pct, monthsNeeded:number|null, projectedDate:string|null}}
 */
export function projectGoal(goal, avgMonthlySavings, from = new Date()) {
  const target = Number(goal?.target) || 0;
  const saved = Number(goal?.saved) || 0;
  const remaining = Math.max(0, round2(target - saved));
  const pct = target > 0 ? Math.min(1, saved / target) : 0;
  if (remaining === 0 && target > 0) {
    return { remaining, pct: 1, monthsNeeded: 0, projectedDate: todayISO(from) };
  }
  if (!avgMonthlySavings || avgMonthlySavings <= 0 || target <= 0) {
    return { remaining, pct, monthsNeeded: null, projectedDate: null };
  }
  const monthsNeeded = Math.ceil(remaining / avgMonthlySavings);
  const d = new Date(from.getFullYear(), from.getMonth() + monthsNeeded, from.getDate());
  return { remaining, pct, monthsNeeded, projectedDate: todayISO(d) };
}

// ---------- formatting / export ----------
export function formatINR(n, { decimals = 0 } = {}) {
  const value = Number(n) || 0;
  const sign = value < 0 ? '-' : '';
  const formatted = Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}₹${formatted}`;
}

export function toCSV(transactions = []) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['date', 'description', 'amount', 'category', 'confidence', 'matched_keyword']];
  for (const tx of [...transactions].sort((a, b) => (a.date || '').localeCompare(b.date || ''))) {
    rows.push([tx.date, tx.description, tx.amount, tx.category, tx.confidence ?? '', tx.matchedKeyword ?? '']);
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n') + '\n';
}
