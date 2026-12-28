import {
  CATEGORIES, EXPENSE_CATEGORIES, parseTransactionText, parseCSV, aggregate,
  checkBudgets, projectGoal, formatINR, toCSV, makeTransaction,
} from './logic.mjs';
import { SAMPLE_TRANSACTIONS, SAMPLE_TEXT } from './sample-data.js';

const LS = { tx: 'kharchalens.transactions', budgets: 'kharchalens.budgets', goal: 'kharchalens.goal' };
// Category colours: distinct hues that also differ in lightness, so the
// donut never relies on a red/green pair alone; legend labels carry the rest.
const COLORS = {
  Food: '#c2410c', Travel: '#0369a1', 'Recharge/Bills': '#6d28d9', Shopping: '#be185d',
  Groceries: '#15803d', Health: '#b91c1c', Entertainment: '#a16207', Education: '#0f766e',
  Income: '#0c6b45', Other: '#64748b',
};
const DEFAULT_BUDGETS = { Food: 6000, Travel: 4000, 'Recharge/Bills': 16000, Shopping: 5000, Groceries: 8000, Health: 3000, Entertainment: 2000, Education: 3000, Other: 3000 };

const $ = (id) => document.getElementById(id);
const load = (key, fallback) => {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; }
  catch { return fallback; }
};
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let transactions = load(LS.tx, []);
let budgets = load(LS.budgets, { ...DEFAULT_BUDGETS });
let goal = load(LS.goal, { name: '', target: 0, saved: 0 });

function persist() { save(LS.tx, transactions); save(LS.budgets, budgets); save(LS.goal, goal); }
function setStatus(msg) { $('input-status').textContent = msg; }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- charts (hand-rolled SVG, no libraries) ----------
function donutSVG(breakdown, total) {
  const r = 70; const c = 2 * Math.PI * r;
  let offset = 0;
  const segments = breakdown.map(({ category, total: t }) => {
    const frac = total ? t / total : 0;
    const seg = `<circle cx="95" cy="95" r="${r}" fill="none" stroke="${COLORS[category] || COLORS.Other}"
      stroke-width="30" stroke-dasharray="${Math.max(0, frac * c - 2)} ${c}" stroke-dashoffset="${-offset * c}">
      <title>${esc(category)}: ${formatINR(t)} (${Math.round(frac * 100)}%)</title></circle>`;
    offset += frac;
    return seg;
  }).join('');
  return `<svg viewBox="0 0 190 190" role="img" aria-label="Spending by category, total ${formatINR(total)}">
    <g transform="rotate(-90 95 95)">${segments}</g>
    <text class="donut-caption" x="95" y="86" text-anchor="middle" font-size="12">Total expense</text>
    <text class="donut-total" x="95" y="112" text-anchor="middle" font-size="19">${formatINR(total)}</text></svg>`;
}

function trendSVG(trend) {
  if (!trend.length) return '<p class="empty">No monthly data yet. Add transactions from one or more months and the income-versus-expense trend will be drawn here.</p>';
  const W = 520; const H = 230; const pad = 34; const base = H - 34;
  const max = Math.max(...trend.flatMap((m) => [m.income, m.expense]), 1);
  const slot = (W - pad * 2) / trend.length;
  const bw = Math.min(34, slot / 3);
  const bars = trend.map((m, i) => {
    const x = pad + i * slot + slot / 2;
    const ih = (m.income / max) * (base - 52);
    const eh = (m.expense / max) * (base - 52);
    const label = new Date(`${m.month}-02T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    // Stagger the two value labels when the bars are near-equal height,
    // so the direct labels never collide.
    const close = Math.abs(ih - eh) < 24;
    const incomeLabelY = base - ih - (close && ih >= eh ? 22 : 6);
    const expenseLabelY = base - eh - (close && eh > ih ? 22 : 6);
    return `
      <rect x="${x - bw - 3}" y="${base - ih}" width="${bw}" height="${ih}" rx="4" fill="#0c6b45"><title>${label} income ${formatINR(m.income)}</title></rect>
      <rect x="${x + 3}" y="${base - eh}" width="${bw}" height="${eh}" rx="4" fill="#24365e"><title>${label} expense ${formatINR(m.expense)}</title></rect>
      <text x="${x - bw / 2 - 3}" y="${incomeLabelY}" text-anchor="middle" fill="#095738" font-size="11" font-weight="600">${formatINR(m.income)}</text>
      <text x="${x + bw / 2 + 3}" y="${expenseLabelY}" text-anchor="middle" fill="#24365e" font-size="11" font-weight="600">${formatINR(m.expense)}</text>
      <text x="${x}" y="${base + 20}" text-anchor="middle" fill="#4c5a6e" font-size="12">${esc(label)}</text>
      <text x="${x}" y="${Math.min(incomeLabelY, expenseLabelY) - 16}" text-anchor="middle" fill="#16233d" font-size="11">net ${formatINR(m.net)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly income versus expense">
    ${[0.25, 0.5, 0.75, 1].map((f) => `<line x1="${pad}" y1="${base - f * (base - 52)}" x2="${W - pad}" y2="${base - f * (base - 52)}" stroke="#e3e8df"/>`).join('')}
    <line x1="${pad}" y1="${base}" x2="${W - pad}" y2="${base}" stroke="#16233d" stroke-width="1.5"/>${bars}</svg>`;
}

// ---------- render ----------
function render() {
  const agg = aggregate(transactions);

  $('stat-income').textContent = formatINR(agg.totalIncome);
  $('stat-expense').textContent = formatINR(agg.totalExpense);
  $('stat-net').textContent = formatINR(agg.netSavings);
  $('stat-net').className = agg.netSavings >= 0 ? 'pos' : 'neg';
  $('stat-rate').textContent = agg.totalIncome > 0 ? `${Math.round(agg.savingsRate * 100)}%` : '—';
  $('stat-count').textContent = `${agg.count} transaction${agg.count === 1 ? '' : 's'} · ${agg.monthsWithData} month${agg.monthsWithData === 1 ? '' : 's'}`;
  $('stat-avg').textContent = `Avg / month: ${formatINR(agg.avgMonthlySavings)}`;
  $('stat-biggest').textContent = agg.biggestExpense
    ? `Biggest: ${agg.biggestExpense.description} (${formatINR(-agg.biggestExpense.amount)})` : 'Biggest: —';

  // Donut + legend
  $('donut-empty').style.display = agg.categoryBreakdown.length ? 'none' : '';
  $('donut').innerHTML = agg.categoryBreakdown.length ? donutSVG(agg.categoryBreakdown, agg.totalExpense) : '';
  $('category-legend').innerHTML = agg.categoryBreakdown.map(({ category, total, share }) => `
    <li><span><span class="dot" style="background:${COLORS[category] || COLORS.Other}"></span>${esc(category)}</span>
    <span>${formatINR(total)} · ${Math.round(share * 100)}%</span></li>`).join('');

  $('trend').innerHTML = trendSVG(agg.monthlyTrend);

  $('merchants-empty').style.display = agg.topMerchants.length ? 'none' : '';
  $('top-merchants').innerHTML = agg.topMerchants.map((m) =>
    `<li>${esc(m.name)}<span class="amt">${formatINR(m.total)}</span></li>`).join('');

  renderBudgets(agg);
  renderGoal(agg);
  renderTransactions();
}

function renderBudgets(agg) {
  // Budgets are monthly limits, so judge them against the latest month
  // present in the data — not all-time spending.
  const latestMonth = agg.monthlyTrend.length ? agg.monthlyTrend[agg.monthlyTrend.length - 1].month : null;
  const monthAgg = latestMonth
    ? aggregate(transactions.filter((t) => (t.date || '').startsWith(latestMonth)))
    : agg;
  const rows = checkBudgets(monthAgg.byCategory, budgets);
  const alerts = rows.filter((r) => r.status === 'over' || r.status === 'warning');
  $('budget-alerts').innerHTML = alerts.map((r) => r.status === 'over'
    ? `<p class="alert"><strong>Over budget:</strong> ${esc(r.category)} is over budget by ${formatINR(-r.remaining)} (${formatINR(r.spent)} of ${formatINR(r.limit)}).</p>`
    : `<p class="alert warning"><strong>Nearly there:</strong> ${esc(r.category)} is at ${Math.round(r.pct * 100)}% of its ${formatINR(r.limit)} budget.</p>`).join('');

  $('budgets').innerHTML = rows.map((r) => `
    <div class="budget-row">
      <span>${esc(r.category)}</span>
      <span>
        <span class="bar"><i class="${r.status === 'over' ? 'over' : r.status === 'warning' ? 'warning' : ''}"
          style="width:${r.pct === null ? 0 : Math.min(100, r.pct * 100)}%"></i></span>
        <span class="budget-meta">${formatINR(r.spent)} spent${r.limit ? ` of ${formatINR(r.limit)} · ${r.remaining >= 0 ? `${formatINR(r.remaining)} left` : `${formatINR(-r.remaining)} over`}` : ' · no limit set'}</span>
      </span>
      <input type="number" min="0" step="100" data-budget="${esc(r.category)}" value="${r.limit || ''}"
        placeholder="Limit ₹" aria-label="${esc(r.category)} budget limit in rupees">
    </div>`).join('');

  document.querySelectorAll('[data-budget]').forEach((input) => {
    input.addEventListener('change', () => {
      budgets[input.dataset.budget] = Math.max(0, Number(input.value) || 0);
      persist(); render();
    });
  });
}

function renderGoal(agg) {
  $('goal-name').value = goal.name || '';
  $('goal-target').value = goal.target || '';
  $('goal-saved').value = goal.saved || '';
  const view = $('goal-view');
  if (!goal.target) {
    view.innerHTML = '<p class="empty">Set a goal to see a projected completion date based on your average monthly savings.</p>';
    return;
  }
  const p = projectGoal(goal, agg.avgMonthlySavings);
  const when = p.monthsNeeded === 0 ? 'Goal reached — nicely done.'
    : p.projectedDate ? `At your average saving of ${formatINR(agg.avgMonthlySavings)}/month, you reach it in ~${p.monthsNeeded} month${p.monthsNeeded === 1 ? '' : 's'} — around <strong>${new Date(`${p.projectedDate}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong>.`
    : 'Add income transactions so KharchaLens can estimate your monthly saving and project a date.';
  view.innerHTML = `
    <p><strong>${esc(goal.name || 'Savings goal')}</strong>: ${formatINR(goal.saved)} of ${formatINR(goal.target)}
       (${Math.round(p.pct * 100)}%) · ${formatINR(p.remaining)} to go</p>
    <div class="bar"><i style="width:${p.pct * 100}%"></i></div>
    <p class="hint">${when}</p>`;
}

function renderTransactions() {
  const sorted = [...transactions].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  $('tx-count').textContent = transactions.length ? `(${transactions.length})` : '';
  $('tx-empty').style.display = transactions.length ? 'none' : '';
  $('tx-body').innerHTML = sorted.map((tx) => `
    <tr>
      <td>${esc(tx.date)}</td>
      <td>${esc(tx.description)}</td>
      <td class="amt ${tx.amount >= 0 ? 'pos' : 'neg'}">${tx.amount >= 0 ? '+' : ''}${formatINR(tx.amount)}</td>
      <td><select data-cat="${esc(tx.id)}" aria-label="Category for ${esc(tx.description)}">
        ${CATEGORIES.map((c) => `<option ${c === tx.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}
      </select></td>
      <td class="why">${tx.matchedKeyword ? `“${esc(tx.matchedKeyword)}”` : 'no keyword'}<span class="conf">${Math.round((tx.confidence ?? 0) * 100)}%</span></td>
      <td><button class="del" data-del="${esc(tx.id)}" title="Delete transaction" aria-label="Delete ${esc(tx.description)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></td>
    </tr>`).join('');

  document.querySelectorAll('[data-cat]').forEach((sel) => sel.addEventListener('change', () => {
    const tx = transactions.find((t) => t.id === sel.dataset.cat);
    if (tx) { tx.category = sel.value; tx.confidence = 1; tx.matchedKeyword = 'manual override'; persist(); render(); }
  }));
  document.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', () => {
    transactions = transactions.filter((t) => t.id !== btn.dataset.del);
    persist(); render();
  }));
}

// ---------- actions ----------
function addTransactions(newTx, sourceLabel) {
  if (!newTx.length) { setStatus(`No transactions found in ${sourceLabel}. Check the format and try again.`); return; }
  transactions = [...transactions, ...newTx];
  persist(); render();
  setStatus(`Added ${newTx.length} transaction${newTx.length === 1 ? '' : 's'} from ${sourceLabel}. Stored only on this device.`);
}

$('parse-btn').addEventListener('click', () => {
  const { transactions: parsed, skipped } = parseTransactionText($('paste-box').value);
  addTransactions(parsed, 'pasted text');
  if (parsed.length && skipped) setStatus(`${$('input-status').textContent} (${skipped} line${skipped === 1 ? '' : 's'} skipped — no amount found.)`);
  if (parsed.length) $('paste-box').value = '';
});

$('csv-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const { transactions: parsed, skipped } = parseCSV(await file.text());
  addTransactions(parsed, file.name);
  if (parsed.length && skipped) setStatus(`${$('input-status').textContent} (${skipped} row${skipped === 1 ? '' : 's'} skipped.)`);
  e.target.value = '';
});

$('sample-btn').addEventListener('click', () => {
  transactions = SAMPLE_TRANSACTIONS.map((t) => makeTransaction(t));
  persist(); render();
  setStatus(`Loaded ${transactions.length} sample transactions (Nov–Dec 2026). Replace them anytime by clearing data.`);
});

$('sample-text-btn').addEventListener('click', () => { $('paste-box').value = SAMPLE_TEXT; $('paste-box').focus(); });

$('export-btn').addEventListener('click', () => {
  if (!transactions.length) { setStatus('Nothing to export yet.'); return; }
  const blob = new Blob([toCSV(transactions)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kharchalens-transactions.csv';
  a.click();
  URL.revokeObjectURL(a.href);
});

$('clear-btn').addEventListener('click', () => {
  if (!confirm('Delete all transactions, budgets and your goal from this device? This cannot be undone.')) return;
  transactions = []; budgets = { ...DEFAULT_BUDGETS }; goal = { name: '', target: 0, saved: 0 };
  Object.values(LS).forEach((k) => localStorage.removeItem(k));
  render();
  setStatus('All data cleared from this device.');
});

$('goal-save').addEventListener('click', () => {
  goal = {
    name: $('goal-name').value.trim(),
    target: Math.max(0, Number($('goal-target').value) || 0),
    saved: Math.max(0, Number($('goal-saved').value) || 0),
  };
  persist(); render();
});

render();
