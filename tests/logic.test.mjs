import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  categorize, parseTransactionText, parseCSV, parseDate, aggregate,
  checkBudgets, projectGoal, formatINR, toCSV, makeTransaction,
} from '../js/logic.mjs';
import { SAMPLE_TRANSACTIONS } from '../js/sample-data.js';

// ---------- categorization ----------
test('categorize: known merchants get high confidence + matched keyword', () => {
  assert.deepEqual(categorize('Zomato order'),
    { category: 'Food', confidence: 0.95, matchedKeyword: 'zomato' });
  assert.equal(categorize('Uber cab ride').category, 'Travel');
  assert.equal(categorize('Blinkit groceries').category, 'Groceries');
  assert.equal(categorize('Netflix subscription').category, 'Entertainment');
  assert.equal(categorize('Jio recharge').category, 'Recharge/Bills');
  assert.equal(categorize('Amazon shopping').category, 'Shopping');
  assert.equal(categorize('Apollo Pharmacy medicine').category, 'Health');
  assert.equal(categorize('Udemy course').category, 'Education');
  assert.equal(categorize('Salary credited').category, 'Income');
  assert.equal(categorize('House rent transfer to landlord').category, 'Recharge/Bills');
});

test('categorize: unknown falls back to Other with low confidence', () => {
  const r = categorize('Random transfer to friend');
  assert.equal(r.category, 'Other');
  assert.ok(r.confidence < 0.5);
  assert.equal(r.matchedKeyword, null);
});

test('categorize: longer specific keyword beats generic one', () => {
  // "amazon" (Shopping, strong) should win over generic words
  assert.equal(categorize('Amazon order food items').category, 'Shopping');
});

// ---------- dates ----------
test('parseDate: Indian and ISO formats', () => {
  assert.equal(parseDate('12-11-26'), '2026-11-12');
  assert.equal(parseDate('01/12/2026'), '2026-12-01');
  assert.equal(parseDate('2026-11-03'), '2026-11-03');
  assert.equal(parseDate('08 Dec 2026'), '2026-12-08');
  assert.equal(parseDate('Dec 8, 2026'), '2026-12-08');
  assert.equal(parseDate('no date here'), null);
});

// ---------- SMS / text parsing ----------
test('parse SMS debit with VPA handle', () => {
  const { transactions, skipped } = parseTransactionText(
    'Rs.420.00 debited from a/c XX1234 on 03-11-26 to VPA zomato@paytm UPI Ref 432109876543');
  assert.equal(skipped, 0);
  assert.equal(transactions.length, 1);
  const [tx] = transactions;
  assert.equal(tx.amount, -420);
  assert.equal(tx.date, '2026-11-03');
  assert.equal(tx.category, 'Food');
  assert.match(tx.description.toLowerCase(), /zomato/);
});

test('parse SMS credit salary with Indian comma amount', () => {
  const { transactions } = parseTransactionText(
    'INR 52,000 credited to your account on 01/12/2026 from EMPLOYER SALARY');
  assert.equal(transactions[0].amount, 52000);
  assert.equal(transactions[0].date, '2026-12-01');
  assert.equal(transactions[0].category, 'Income');
});

test('parse "debited by Rs ... towards Netflix"', () => {
  const { transactions } = parseTransactionText(
    'Your a/c debited by Rs 499 on 08 Dec 2026 towards Netflix');
  assert.equal(transactions[0].amount, -499);
  assert.equal(transactions[0].date, '2026-12-08');
  assert.equal(transactions[0].category, 'Entertainment');
});

test('parse simple amount-description lines, signs respected', () => {
  const { transactions, skipped } = parseTransactionText([
    '250 Blinkit groceries',
    'Swiggy 356',
    '-180 Uber cab',
    '+5000 freelance payment received',
    'this line has no amount',
    '',
  ].join('\n'));
  assert.equal(transactions.length, 4);
  assert.equal(skipped, 1);
  assert.equal(transactions[0].amount, -250);
  assert.equal(transactions[0].category, 'Groceries');
  assert.equal(transactions[1].amount, -356);
  assert.equal(transactions[1].category, 'Food');
  assert.equal(transactions[2].amount, -180);
  assert.equal(transactions[2].category, 'Travel');
  assert.equal(transactions[3].amount, 5000);
  assert.equal(transactions[3].category, 'Income');
});

// ---------- CSV parsing ----------
test('parse CSV with header date,description,amount (signed)', () => {
  const { transactions, skipped } = parseCSV([
    'date,description,amount',
    '2026-11-03,Zomato order,-420',
    '2026-11-01,Salary credited,52000',
    '2026-11-04,"Amazon, shopping",-1999',
  ].join('\n'));
  assert.equal(skipped, 0);
  assert.equal(transactions.length, 3);
  assert.equal(transactions[0].amount, -420);
  assert.equal(transactions[0].category, 'Food');
  assert.equal(transactions[1].amount, 52000);
  assert.equal(transactions[2].description, 'Amazon, shopping');
  assert.equal(transactions[2].amount, -1999);
});

test('parse CSV without header, DD-MM-YYYY dates, ₹ and commas', () => {
  const { transactions } = parseCSV([
    '03-11-2026,Uber cab,-240',
    '01-11-2026,Salary,"₹52,000"',
  ].join('\n'));
  assert.equal(transactions[0].date, '2026-11-03');
  assert.equal(transactions[0].amount, -240);
  assert.equal(transactions[1].amount, 52000);
});

test('parse CSV with debit/credit columns', () => {
  const { transactions } = parseCSV([
    'Date,Narration,Debit,Credit',
    '2026-11-05,Swiggy dinner,356,',
    '2026-11-15,Freelance payment received,,8000',
  ].join('\n'));
  assert.equal(transactions[0].amount, -356);
  assert.equal(transactions[1].amount, 8000);
});

test('parse CSV skips rows without a usable amount', () => {
  const { transactions, skipped } = parseCSV('date,description,amount\n2026-11-03,Broken row,abc\n2026-11-04,Zomato,-100');
  assert.equal(transactions.length, 1);
  assert.equal(skipped, 1);
});

// ---------- aggregation ----------
test('aggregate: totals, savings rate, categories, merchants, biggest', () => {
  const txs = [
    makeTransaction({ date: '2026-11-01', description: 'Salary credited', amount: 50000 }),
    makeTransaction({ date: '2026-11-03', description: 'Zomato order', amount: -500 }),
    makeTransaction({ date: '2026-11-10', description: 'Zomato lunch', amount: -300 }),
    makeTransaction({ date: '2026-12-01', description: 'Salary credited', amount: 50000 }),
    makeTransaction({ date: '2026-12-04', description: 'Amazon shopping', amount: -4200 }),
  ];
  const agg = aggregate(txs);
  assert.equal(agg.totalIncome, 100000);
  assert.equal(agg.totalExpense, 5000);
  assert.equal(agg.netSavings, 95000);
  assert.equal(agg.savingsRate, 0.95);
  assert.equal(agg.byCategory.Food, 800);
  assert.equal(agg.byCategory.Shopping, 4200);
  assert.equal(agg.categoryBreakdown[0].category, 'Shopping');
  assert.equal(agg.topMerchants[0].name, 'Amazon');
  assert.equal(agg.biggestExpense.description, 'Amazon shopping');
  assert.equal(agg.monthlyTrend.length, 2);
  assert.equal(agg.monthlyTrend[0].month, '2026-11');
  assert.equal(agg.monthlyTrend[0].net, 49200);
  assert.equal(agg.avgMonthlySavings, 47500);
});

test('aggregate: empty input is all zeros, no NaN', () => {
  const agg = aggregate([]);
  assert.equal(agg.totalIncome, 0);
  assert.equal(agg.totalExpense, 0);
  assert.equal(agg.savingsRate, 0);
  assert.equal(agg.biggestExpense, null);
});

test('sample data: ~60 transactions across 2 months, sane totals', () => {
  assert.ok(SAMPLE_TRANSACTIONS.length >= 55, `got ${SAMPLE_TRANSACTIONS.length}`);
  const agg = aggregate(SAMPLE_TRANSACTIONS.map((t) => makeTransaction(t)));
  assert.equal(agg.monthsWithData, 2);
  assert.ok(agg.totalIncome > 100000);
  assert.ok(agg.totalExpense > 0 && agg.totalExpense < agg.totalIncome);
  assert.ok(agg.savingsRate > 0 && agg.savingsRate < 1);
});

// ---------- budgets & goals ----------
test('checkBudgets: ok / warning / over / none', () => {
  const rows = checkBudgets(
    { Food: 6500, Travel: 1700, Shopping: 1000 },
    { Food: 6000, Travel: 2000, Shopping: 5000 });
  const by = Object.fromEntries(rows.map((r) => [r.category, r]));
  assert.equal(by.Food.status, 'over');
  assert.equal(by.Food.remaining, -500);
  assert.equal(by.Travel.status, 'warning'); // 85%
  assert.equal(by.Shopping.status, 'ok');
  assert.equal(by.Health.status, 'none');
});

test('projectGoal: months + date, reached, and no-savings cases', () => {
  const from = new Date(2026, 11, 28);
  const p = projectGoal({ name: 'Phone', target: 60000, saved: 15000 }, 15000, from);
  assert.equal(p.remaining, 45000);
  assert.equal(p.monthsNeeded, 3);
  assert.equal(p.projectedDate, '2027-03-28');
  assert.equal(projectGoal({ target: 1000, saved: 1000 }, 500, from).monthsNeeded, 0);
  assert.equal(projectGoal({ target: 1000, saved: 0 }, 0, from).projectedDate, null);
});

// ---------- formatting / export ----------
test('formatINR uses Indian number system', () => {
  assert.equal(formatINR(52000), '₹52,000');
  assert.equal(formatINR(1234567), '₹12,34,567');
  assert.equal(formatINR(-420), '-₹420');
});

test('toCSV round-trips through parseCSV', () => {
  const txs = [
    makeTransaction({ date: '2026-11-03', description: 'Zomato, order', amount: -420 }),
    makeTransaction({ date: '2026-11-01', description: 'Salary credited', amount: 52000 }),
  ];
  const { transactions } = parseCSV(toCSV(txs));
  assert.equal(transactions.length, 2);
  assert.deepEqual(transactions.map((t) => t.amount).sort((a, b) => a - b), [-420, 52000]);
});
