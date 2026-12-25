// Whole Form 16s where the employer deducted exactly the right tax. The refund must
// then be nil, or the tool must say what is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import rules from '../js/rules/fy2025-26.js';
import { taxOnIncome } from '../js/engine/tax.js';
import { computeReturn } from '../js/engine/return.js';
import { runChecks, compareWithForm16 } from '../js/engine/checks.js';
import { parseForm16 } from '../js/readers/form16.js';
import { applyRead, describeRead } from '../js/apply.js';

const f = (n) => n.toFixed(2);
// Last year's new regime, to see what an older Form 16 does
const lastYear = structuredClone(rules); lastYear.slabs.new = [[300000, 0], [700000, .05], [1000000, .1], [1200000, .15], [1500000, .2], [Infinity, .3]]; lastYear.rebate.new = { limit: 700000, max: 25000 };
function form16(o) {
  const c = { salary: 0, perq: 0, otherEmp: 0, hra: 0, other14: 0, gratuity: 0, prof: 0, other: 0, house: 0, c80: 0, nps1b: 0, npsE: 0, health: 0, regime: 'new', ay: '2026-27', R: rules, ...o };
  const gross = c.salary + c.perq, ex = c.hra + c.other14 + c.gratuity, cur = gross - ex, std = c.regime === 'new' ? 75000 : 50000;
  const inc = cur + c.otherEmp - std - c.prof, gti = inc + c.house + c.other, ded = c.c80 + c.nps1b + c.npsE + c.health, ti = gti - ded;
  const t = taxOnIncome({ rules: c.R, regime: c.regime, totalIncome: Math.round(ti / 10) * 10 }), r = (a, b) => `${a}\t${f(b)}`;
  return { expected: t.total, lines: ['FORM NO. 16', 'PART A', 'Assessment Year\tPeriod with the Employer', `${c.ay}\t01-Apr-20${Number(c.ay.slice(2, 4)) - 1}\t31-Mar-20${c.ay.slice(2, 4)}`,
    'Summary of amount paid/credited and tax deducted at source thereon in respect of the employee', `Q1\tQVAAAAAA\t${f(gross)}\t${f(t.total)}\t${f(t.total)}`, `Total (Rs.)\t\t${f(gross)}\t${f(t.total)}\t${f(t.total)}`,
    'PART B', `Whether opting out of taxation u/s 115BAC(1A)? ${c.regime === 'old' ? 'Yes' : 'No'}`, '1. Gross Salary', r('(a) Salary as per provisions contained in section 17(1)', c.salary), r('(b) Value of perquisites under section 17(2)', c.perq), r('(c) Profits in lieu of salary under section 17(3)', 0), r('(d) Total', gross),
    r('(e) Reported total amount of salary received from other employer(s)', c.otherEmp), '2. Less: Allowances to the extent exempt under section 10', r('(b) Death-cum-retirement gratuity under section 10(10)', c.gratuity), r('(e) House rent allowance under section 10(13A)', c.hra), r('(f) Other special allowances under section 10(14)', c.other14), r('(h) Total amount of any other exemption under section 10', 0), r('(i) Total amount of exemption claimed under section 10', ex),
    r('3. Total amount of salary received from current employer', cur), '4. Less: Deductions under section 16', r('(a) Standard deduction under section 16(ia)', std), r('(b) Entertainment allowance under section 16(ii)', 0), r('(c) Tax on employment under section 16(iii)', c.prof), r('5. Total amount of deductions under section 16', std + c.prof), r('6. Income chargeable under the head "Salaries"', inc),
    '7. Add: Any other income reported by the employee', r('(a) Income (or admissible loss) from house property reported by employee offered for TDS', c.house), r('(b) Income under the head Other Sources offered for TDS', c.other), r('8. Total amount of other income reported by the employee', c.house + c.other), r('9. Gross total income', gti), '10. Deductions under Chapter VI-A',
    r('(a) Deduction in respect of life insurance premia, contributions to provident fund etc. under section 80C', c.c80), r('(d) Total deduction under section 80C, 80CCC and 80CCD(1)', c.c80), r('(e) Deductions in respect of amount paid/deposited to notified pension scheme under section 80CCD (1B)', c.nps1b), r('(f) Deduction in respect of contribution by Employer to pension scheme under section 80CCD (2)', c.npsE), r('(g) Deduction in respect of health insurance premia under section 80D', c.health),
    r('11. Aggregate of deductible amount under Chapter VI-A', ded), r('12. Total taxable income (9-11)', ti), r('13. Tax on total income', t.before), r('14. Rebate under section 87A, if applicable', t.rebate), r('15. Surcharge, wherever applicable', t.surcharge), r('16. Health and education cess', t.cess), r('17. Tax payable (13+15+16-14)', t.total), r('18. Less: Relief under section 89', 0), r('19. Net tax payable (17-18)', t.total)] };
}
const CASES = {
  'new, plain': { salary: 2000000 }, 'new, perquisites': { salary: 2500000, perq: 600000 }, 'new, 10(14) exemption': { salary: 2000000, other14: 60000 }, 'new, employer NPS': { salary: 2200000, npsE: 120000 },
  'new, other income': { salary: 2000000, other: 150000 }, 'new, previous employer': { salary: 1400000, otherEmp: 700000 }, 'new, rent income': { salary: 2000000, house: 140000 },
  'old, HRA and 80C': { regime: 'old', salary: 1800000, hra: 300000, prof: 2400, c80: 150000, health: 25000 }, 'old, home loan': { regime: 'old', salary: 1800000, hra: 100000, house: -200000, c80: 150000, nps1b: 50000 },
  'last year, new': { salary: 1998170, ay: '2025-26', R: lastYear }, 'last year, 25 lakh': { salary: 2500000, ay: '2025-26', R: lastYear },
};

const blank = (filing) => ({ profile: { age: 'below60', residency: 'ROR', filing, originalRegime: 'new', regime: 'auto' }, employers: [], houses: [], other: {}, trades: [], losses: {}, rates: {}, foreign: {}, deductions: {}, taxes: {}, exempt: {}, files: [] });
const add = (o, filing = 'ontime') => {
  const g = form16(o), read = parseForm16(g.lines), s = blank(filing);
  assert.equal(read.values.tds, g.expected);
  applyRead(s, read, 'x.pdf');
  const calc = computeReturn(s, rules);
  return { s, calc, read, net: calc.result.net, doubts: runChecks(s, calc, rules, '2026-07-01').filter((x) => x.doubt).map((x) => x.title), cmp: compareWithForm16(s, calc, rules) };
};

test('new regime: a correctly taxed salary gives no refund', () => {
  for (const k of ['new, plain', 'new, perquisites', 'new, 10(14) exemption', 'new, employer NPS', 'new, other income']) {
    const r = add(CASES[k]);
    assert.ok(Math.abs(r.net) < 10, k); assert.deepEqual([r.doubts, r.cmp.reasons, r.read.warnings], [[], [], []], k);
  }
});

test('old regime: no refund when the old regime is kept, and the switch is explained otherwise', () => {
  for (const k of ['old, HRA and 80C', 'old, home loan']) {
    const r = add(CASES[k]);
    r.s.profile.regime = 'old';
    assert.ok(Math.abs(computeReturn(r.s, rules).result.net) < 10, k);
    assert.match(add(CASES[k], 'late').cmp.reasons.join(' '), /used the old regime and this return uses the new regime.*Correcting a filed return/);
  }
});

test('income the employer taxed but this return lacks is flagged, not turned into a refund silently', () => {
  assert.deepEqual(add(CASES['new, previous employer']).doubts, ['Salary from your other employer is missing']);
  assert.deepEqual(add(CASES['new, rent income']).doubts, ['Rent income is missing']);
});

test('a Form 16 from another year is refused', () => {
  const r = add(CASES['last year, new']);
  assert.ok(describeRead(r.read, rules).wrongYear);
  assert.match(r.doubts[0], /for another year \(2025-26\)/);
  // Even if the year cannot be read, the tax on the form gives it away
  const g = form16(CASES['last year, new']), s = blank('ontime');
  applyRead(s, { ...parseForm16(g.lines), year: '' }, 'x.pdf');
  assert.match(runChecks(s, computeReturn(s, rules), rules, '2026-07-01').find((x) => x.doubt).title, /does not fit this year/);
});

test('the year is found in the ways it is printed', () => {
  const y = (...l) => parseForm16(['FORM NO. 16', ...l, 'Salary as per section 17(1) 100.00']).year;
  assert.equal(y('Assessment Year 2026-27'), '2026-27');
  assert.equal(y('Assessment Year: 2026-2027'), '2026-27');
  assert.equal(y('Assessment Year Period with the Employer', 'x'.repeat(300), '2025-26 01-Apr-2024 31-Mar-2025'), '2025-26');
  assert.equal(y('Financial Year 2025-26'), '2026-27');
  assert.equal(y('Period with the Employer From To', '01-Apr-2025 31-Mar-2026'), '2026-27');
  assert.equal(y('no year here'), '');
});
