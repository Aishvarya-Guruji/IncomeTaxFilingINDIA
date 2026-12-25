import test from 'node:test';
import assert from 'node:assert/strict';
import rules from '../js/rules/fy2025-26.js';
import { computeReturn } from '../js/engine/return.js';
import { withRates, ratesNeeded, holdingsFromTrades, holdingValues, endOfPreviousMonth } from '../js/engine/foreign.js';
import { runChecks, compareWithAis } from '../js/engine/checks.js';
import { filingSheet, sheetAsText } from '../js/engine/filing-sheet.js';
import sample from '../js/sample.js';

const base = { profile: { age: 'below60', residency: 'ROR', filing: 'ontime' }, employers: [{ salary: 1500000, tds: 100000 }], houses: [], trades: [], other: {} };
const foreignTrade = { type: 'foreign', name: 'EXMP', currency: 'USD', bought: '2023-03-15', sold: '2025-08-20', qty: 10, cost: 1000, sale: 1500 };

test('exchange rates: sale uses the end of the previous month', () => {
  assert.equal(endOfPreviousMonth('2025-08-20'), '2025-07-31');
  assert.equal(endOfPreviousMonth('2026-01-05'), '2025-12-31');
  const s = { ...base, trades: [foreignTrade], rates: {} };
  assert.deepEqual(ratesNeeded(s, rules).map((x) => x.key), ['USD|2023-03-15', 'USD|2025-07-31']);
  assert.equal(computeReturn(withRates(s), rules).cg.used.length, 0);
  s.rates = { 'USD|2023-03-15': 82, 'USD|2025-07-31': 87 };
  assert.equal(computeReturn(withRates(s), rules).cg.net.lt112, 1500 * 87 - 1000 * 82);
});

test('shares sold in 2025 are offered for Schedule FA, once', () => {
  const s = { ...base, trades: [foreignTrade, { ...foreignTrade, sold: '2026-02-10' }, { ...foreignTrade, bought: '2026-01-02', sold: '2026-02-10' }], rates: { 'USD|2025-07-31': 87, 'USD|2023-03-15': 82 } };
  const h = holdingsFromTrades(s, rules);
  assert.deepEqual(h.map((x) => [x.qtyEnd, x.proceeds]), [[0, 130500], [10, '']]);
  assert.equal(holdingValues(h[0], s, rules).initial, 82000);
  s.foreign = { holdings: h };
  assert.equal(holdingsFromTrades(s, rules).length, 0);
});

test('differences from the AIS are reported', () => {
  const s = { ...base, other: { savings: 5000, dividends: 900 }, ais: { totals: { salary: 1500000, savings: 5004, dividends: 2500, sales: 40000 } } };
  const c = computeReturn(s, rules);
  assert.deepEqual(compareWithAis(s, c.result).map((x) => [x.key, x.ok]), [['salary', true], ['savings', true], ['dividends', false], ['sales', false]]);
  const titles = runChecks(s, c, rules, '2026-07-01').filter((x) => x.level === 'fix').map((x) => x.title);
  assert.deepEqual(titles, ['Dividends from Indian companies: ₹1,600 less than your AIS', 'Sale of shares and mutual fund units: ₹40,000 less than your AIS']);
});

test('deadlines', () => {
  const s = (filing, today) => { const x = { ...base, profile: { ...base.profile, filing } }; return runChecks(x, computeReturn(x, rules), rules, today).map((q) => q.title).join('; '); };
  assert.match(s('ontime', '2026-12-24'), /due date was 31 July/);
  assert.match(s('late', '2026-12-24'), /File by 31 December/);
  assert.match(s('late', '2027-01-01'), /last date for a late return has passed/);
  assert.match(s('revised', '2027-01-01'), /fee applies to revising/);
});

test('rebate note appears only when gains push income over ₹12 lakh', () => {
  const x = { ...base, employers: [{ salary: 1200000 }], trades: [{ type: 'equity', bought: '2025-05-01', sold: '2025-08-01', cost: 0, sale: 200000, qty: 1 }] };
  assert.ok(runChecks(x, computeReturn(x, rules), rules, '2026-07-01').some((c) => /rebate depends/.test(c.title)));
  assert.ok(!runChecks(base, computeReturn(base, rules), rules, '2026-07-01').some((c) => /rebate depends/.test(c.title)));
});

test('the filing sheet adds up for the sample return', () => {
  const calc = computeReturn(withRates(sample), rules), S = filingSheet(sample, calc, rules);
  assert.equal(calc.form.form, 'ITR-2');
  assert.deepEqual(calc.form.blocks, []);
  assert.ok(calc.cg.rows.every((r) => r.usable), 'every sample sale is usable');
  const ids = S.map((s) => s.id);
  for (const id of ['general', 'salary', '112A', 'cg-F', 'other', 'si', 'fsi', 'fa3', 'ti', 'paid', 'tti']) assert.ok(ids.includes(id), id);
  const tti = Object.fromEntries(S.find((s) => s.id === 'tti').rows.map((r) => [r.label, r.value]));
  const due = tti['Tax before rebate'] - (tti['Rebate, section 87A'] || 0) + (tti.Surcharge || 0) + (tti['Health and education cess'] || 0) - (tti['Foreign tax credit'] || 0) + (tti['Late filing fee, section 234F'] || 0) - tti['Tax already paid'];
  assert.ok(Math.abs(due - (tti.Refund ? -tti.Refund : tti['Tax to pay'])) <= 5);
  const text = sheetAsText(S, 'x');
  assert.ok(!/undefined|NaN|\[object/.test(text), text.match(/.*(undefined|NaN|\[object).*/)?.[0]);
});
