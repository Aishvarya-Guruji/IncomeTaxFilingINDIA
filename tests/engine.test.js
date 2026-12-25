import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import rules from '../js/rules/fy2025-26.js';
import { taxOnIncome } from '../js/engine/tax.js';
import { computeReturn } from '../js/engine/return.js';
import { analyseTrades, schedule112A, csv112A, CSV_112A_HEADER } from '../js/engine/capital-gains.js';

const fixture = (f) => new URL('./fixtures/' + f, import.meta.url);
const profile = { age: 'below60', residency: 'ROR', filing: 'ontime' };
const run = (s) => computeReturn({ profile, employers: [], houses: [], trades: [], ...s, profile: { ...profile, ...s.profile } }, rules);
const trade = (type, bought, sold, cost, sale, x = {}) => ({ type, bought, sold, cost, sale, qty: 100, ...x });

test('matches the official ITR-2 utility on 400 incomes (within ₹2)', () => {
  const cases = JSON.parse(fs.readFileSync(fixture('official-utility-cases.json')));
  assert.equal(cases.length, 400);
  for (const { input, official } of cases) {
    const t = taxOnIncome({ rules, ...input });
    for (const k of ['normalTax', 'specialTax', 'rebate', 'surcharge', 'cess', 'total']) {
      assert.ok(Math.abs(t[k] - official[k]) <= 2, `${k}: ${t[k]} vs ${official[k]} for ${JSON.stringify(input)}`);
    }
  }
});

test('salary of ₹12.75 lakh pays nothing in the new regime', () => {
  const r = run({ employers: [{ salary: 1275000, tds: 20000 }] });
  assert.equal(r.regimes.new.totalIncome, 1200000);
  assert.equal(r.regimes.new.tax.total, 0);
  assert.equal(r.regimes.new.net, -20000);
  assert.equal(r.form.form, 'ITR-1');
});

test('old regime: exemptions, 80C, 80D and home loan', () => {
  const r = run({
    employers: [{ salary: 2000000, exemptOld: 300000, profTax: 2400, tds: 0 }],
    houses: [{ use: 'self', interest: 260000 }],
    deductions: { c80: 210000, nps1b: 50000, healthSelf: 30000, healthParents: 60000, parentsSenior: true },
  });
  const o = r.regimes.old;
  // 17,00,000 − 50,000 − 2,400 = 16,47,600; − 2,00,000 interest; − 1,50,000 − 50,000 − 25,000 − 50,000
  assert.equal(o.salary.income, 1647600);
  assert.equal(o.house.total, -200000);
  assert.equal(o.totalIncome, 1172600);
  // 1,12,500 + 30% of 1,72,600 = 1,64,280; cess 6,571
  assert.equal(o.tax.total, 170851);
  // New regime: 19,25,000 → 1,20,000 + 20% of 3,25,000 = 1,85,000; cess 7,400
  assert.equal(r.regimes.new.totalIncome, 1925000);
  assert.equal(r.regimes.new.tax.total, 192400);
  assert.equal(r.recommended, 'old');
});

test('let-out house: 30% standard deduction, and a loss is not usable in the new regime', () => {
  const s = { employers: [{ salary: 1500000 }], houses: [{ use: 'let', rent: 240000, municipalTax: 10000, interest: 500000 }] };
  const r = run(s);
  assert.equal(r.regimes.old.house.total, 230000 - 69000 - 500000);
  assert.equal(r.regimes.old.pots.salary, 1450000 - 200000);
  assert.equal(r.regimes.old.carryForward.house, 139000);
  assert.equal(r.regimes.new.pots.salary, 1425000);
  assert.equal(r.regimes.new.carryForward.house, 0);
});

test('capital gains are sorted by holding period and type', () => {
  const rows = analyseTrades([
    trade('equity', '2024-06-10', '2025-06-10', 100, 200), // exactly 12 months is short term
    trade('equity', '2024-06-10', '2025-06-11', 100, 200),
    trade('foreign', '2023-07-01', '2025-07-02', 10, 20, { currency: 'USD', buyRate: 82, sellRate: 85 }),
    trade('foreign', '2024-07-01', '2025-07-02', 10, 20, { currency: 'USD', buyRate: 82, sellRate: 85 }),
    trade('debtmf', '2023-04-01', '2025-12-01', 100, 120), // bought after the cut-off: always slab rate
    trade('debtmf', '2023-03-31', '2025-12-01', 100, 120),
    trade('bond', '2024-04-01', '2025-05-01', 100, 120),
    trade('crypto', '2020-01-01', '2025-05-01', 100, 120, { expenses: 5 }),
  ], rules).rows;
  assert.deepEqual(rows.map((r) => r.bucket), ['st20', 'lt112A', 'lt112', 'stSlab', 'stSlab', 'lt112', 'lt112', 'vda']);
  assert.equal(rows[2].gain, 1700 - 820);
  assert.equal(rows[7].gain, 20);
  assert.equal(rows[6].item, 'B2');
});

test('shares held on 31 January 2018 use the higher grandfathered cost', () => {
  const g = (sale, fmv) => analyseTrades([trade('equity', '2015-01-01', '2025-08-01', 10000, sale, { fmv2018: fmv })], rules).rows[0];
  assert.equal(g(50000, 300).gain, 20000); // value that day 30,000 is above cost
  assert.equal(g(25000, 300).gain, 0); // limited to the sale value, so no artificial loss
  assert.equal(g(50000, 50).gain, 40000); // actual cost is higher
});

test('losses: short-term against any gain, long-term only against long-term', () => {
  const r = run({ employers: [{ salary: 3075000 }], trades: [
    trade('equity', '2025-05-01', '2025-09-01', 300000, 200000), // short-term loss 1,00,000
    trade('equity', '2023-05-01', '2025-09-01', 100000, 400000), // listed gain 3,00,000
    trade('fund', '2022-05-01', '2025-09-01', 300000, 250000), // other long-term loss 50,000
  ] }).regimes.new;
  assert.equal(r.pots.lt112A, 150000);
  assert.equal(r.tax.parts.lt112A, 3125);
  const only = run({ employers: [{ salary: 1000000 }], trades: [trade('equity', '2023-05-01', '2025-09-01', 300000, 200000), trade('equity', '2025-05-01', '2025-09-01', 100, 50100)] });
  assert.equal(only.regimes.new.pots.st20, 50000);
  assert.equal(only.regimes.new.carryForward.longTerm, 100000);
  assert.equal(run({ profile: { filing: 'late' }, employers: [{ salary: 1000000 }], trades: [trade('equity', '2023-05-01', '2025-09-01', 300000, 200000)] }).result.carryForward.longTerm, 0);
});

test('an earlier short-term loss is used where it saves the most tax', () => {
  const trades = [trade('equity', '2025-05-01', '2025-09-01', 0, 100000), trade('fund', '2025-05-01', '2025-09-01', 0, 100000)];
  const high = run({ employers: [{ salary: 3075000 }], trades, losses: { shortTerm: 100000 } }).regimes.new;
  assert.deepEqual([high.pots.stSlab, high.pots.st20], [0, 100000]); // 30% slab beats 20%
  const low = run({ employers: [{ salary: 1300000 }], trades, losses: { shortTerm: 100000 } }).regimes.new;
  assert.ok(low.tax.total <= taxOnIncome({ rules, regime: 'new', totalIncome: 1325000, special: { st20: 100000 } }).total);
});

test('a late return cannot use the old regime and pays the late fee', () => {
  const s = { employers: [{ salary: 1800000, exemptOld: 500000 }], deductions: { c80: 150000 }, houses: [{ use: 'self', interest: 200000 }] };
  assert.equal(run(s).chosen, 'old');
  const late = run({ ...s, profile: { filing: 'late' } });
  assert.equal(late.chosen, 'new');
  assert.equal(late.result.lateFee, 5000);
  assert.equal(run({ profile: { filing: 'late' }, employers: [{ salary: 300000 }] }).result.lateFee, 0);
  assert.equal(run({ profile: { filing: 'late' }, employers: [{ salary: 500000 }] }).result.lateFee, 1000);
});

test('foreign tax credit is the lower of the two taxes', () => {
  const r = run({ employers: [{ salary: 3075000 }], other: { foreignDividends: 100000, foreignTax: 25000 } }).regimes.new;
  // 31,00,000 → 5,10,000 + 4% = 5,30,400; average 17.11%
  assert.equal(r.tax.total, 530400);
  assert.equal(r.relief.total, 17110);
});

test('form choice', () => {
  const f = (s) => run(s).form;
  assert.equal(f({ employers: [{ salary: 900000 }], trades: [trade('equity', '2023-05-01', '2025-09-01', 0, 125000)] }).form, 'ITR-1');
  assert.equal(f({ employers: [{ salary: 900000 }], trades: [trade('equity', '2023-05-01', '2025-09-01', 0, 125001)] }).form, 'ITR-2');
  assert.equal(f({ profile: { director: true }, employers: [{ salary: 900000 }] }).form, 'ITR-2');
  assert.equal(f({ profile: { fno: true } }).form, null);
  assert.equal(f({ trades: [trade('equity', '2025-09-01', '2025-09-01', 0, 5)] }).form, null);
  assert.equal(f({ employers: [{ salary: 25000000 }] }).form, null);
});

test('gains by period add up to the final taxable gain', () => {
  const r = run({ trades: [
    trade('equity', '2025-04-02', '2025-06-01', 0, 1000), trade('equity', '2025-04-02', '2025-06-16', 0, 5000),
    trade('equity', '2025-04-02', '2025-12-16', 3000, 0), trade('equity', '2025-04-02', '2026-03-31', 0, 700)] }).regimes.new;
  assert.deepEqual(r.periods.st20, [0, 3000, 0, 0, 700]);
  assert.equal(r.pots.st20, 3700);
});

test('Schedule 112A file has the official header and row rules', () => {
  const official = fs.readFileSync(fixture('official-112A-template.csv'), 'latin1');
  const used = analyseTrades([
    trade('equity', '2015-01-01', '2025-08-01', 10000, 50000, { fmv2018: 300, isin: 'INE000A01001', name: 'Made-up & Co.' }),
    trade('equity', '2020-01-01', '2025-08-01', 10000, 50000), trade('equity', '2021-01-01', '2025-08-01', 5000, 9000, { expenses: 100 })], rules).used;
  const csv = csv112A(used);
  assert.equal(csv.slice(0, official.trimEnd().length), official.trimEnd());
  assert.deepEqual(schedule112A(used), [
    ['BE', 'INE000A01001', 'Made up   Co', 100, 500, 50000, 30000, 10000, 30000, 300, 30000, 0, 30000, 20000],
    ['AE', 'INNOTREQUIRD', 'CONSOLIDATED', '', '', 59000, 15000, 15000, 0, '', 0, 100, 15100, 43900]]);
  assert.equal(CSV_112A_HEADER.length, 14);
});
