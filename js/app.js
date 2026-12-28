import {
  CATEGORIES, EXPENSE_CATEGORIES, parseTransactionText, parseCSV, aggregate,
  checkBudgets, projectGoal, formatINR, toCSV, makeTransaction,
} from './logic.mjs';
import { SAMPLE_TRANSACTIONS, SAMPLE_TEXT } from './sample-data.js';

const LS = { tx: 'kharchalens.transactions', budgets: 'kharchalens.budgets', goal: 'kharchalens.goal' };
const COLORS = {
  Food: '#fb923c', Travel: '#38bdf8', 'Recharge/Bills': '#a78bfa', Shopping: '#f472b6',
  Groceries: '#4ade80', Health: '#f87171', Entertainment: '#facc15', Education: '#2dd4bf',
  Income: '#34d399', Other: '#94a3b8',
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
  return `<svg viewBox="0 0 190 190" role="img" aria-label="Spending by category">${segments}
    <circle cx="95" cy="95" r="52" fill="rgba(11,16,32,.55)"/></svg>`;
}

function trendSVG(trend) {
  if (!trend.length) return '<p class="empty">No monthly data yet.</p>';
  const W = 520; const H = 230; const pad = 34; const base = H - 34;
  const max = Math.max(...trend.flatMap((m) => [m.income, m.expense]), 1);
  const slot = (W - pad * 2) / trend.length;
  const bw = Math.min(34, slot / 3);
  const bars = trend.map((m, i) => {
    const x = pad + i * slot + slot / 2;
    const ih = (m.income / max) * (base - 26);
    const eh = (m.expense / max) * (base - 26);
    const label = new Date(`${m.month}-02T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    return `
      <rect x="${x - bw - 3}" y="${base - ih}" width="${bw}" height="${ih}" rx="5" fill="#34d399"><title>${label} income ${formatINR(m.income)}</title></rect>
      <rect x="${x + 3}" y="${base - eh}" width="${bw}" height="${eh}" rx="5" fill="#fb7185"><title>${label} expense ${formatINR(m.expense)}</title></rect>
      <text x="${x}" y="${base + 20}" text-anchor="middle" fill="#a5b0d6" font-size="12">${esc(label)}</text>
      <text x="${x}" y="${base - Math.max(ih, eh) - 8}" text-anchor="middle" fill="#eef2ff" font-size="11">net ${formatINR(m.net)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly income versus expense">
    <line x1="${pad}" y1="${base}" x2="${W - pad}" y2="${base}" stroke="rgba(255,255,255,.25)"/>${bars}</svg>`;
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
    ? `<p class="alert">⚠ ${esc(r.category)} is over budget by ${formatINR(-r.remaining)} (${formatINR(r.spent)} of ${formatINR(r.limit)}).</p>`
    : `<p class="alert warning">◐ ${esc(r.category)} is at ${Math.round(r.pct * 100)}% of its ${formatINR(r.limit)} budget.</p>`).join('');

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
  const when = p.monthsNeeded === 0 ? '🎉 Goal reached!'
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
      <td><button class="del" data-del="${esc(tx.id)}" title="Delete transaction" aria-label="Delete ${esc(tx.description)}">✕</button></td>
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
