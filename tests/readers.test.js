import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile } from '../js/readers/index.js';
import { parseCsv, toDate } from '../js/readers/tables.js';
import { parseForm16 } from '../js/readers/form16.js';
import { parseAis } from '../js/readers/ais.js';
import { applyRead, describeRead } from '../js/apply.js';
import rules from '../js/rules/fy2025-26.js';
import { maskedLayout } from '../js/readers/layout.js';

// The PDF library expects these browser classes to exist; reading text does not use them.
for (const k of ['DOMMatrix', 'ImageData', 'Path2D']) globalThis[k] ??= class {};

const open = (name) => new File([fs.readFileSync(new URL('./fixtures/' + name, import.meta.url))], name);

test('dates in the formats brokers use', () => {
  assert.equal(toDate('2025-04-01'), '2025-04-01');
  assert.equal(toDate('01-04-2025'), '2025-04-01');
  assert.equal(toDate('04/01/2025', true), '2025-04-01');
  assert.equal(toDate('1 Apr 2025'), '2025-04-01');
  assert.equal(toDate('01-Apr-25'), '2025-04-01');
  assert.equal(toDate('Apr 1, 2025'), '2025-04-01');
  assert.equal(toDate(45748), '2025-04-01');
  assert.equal(toDate('31/02/2025'), '');
  assert.equal(toDate('Total'), '');
});

test('csv with quotes, commas and line breaks inside cells', () => {
  assert.deepEqual(parseCsv('a,"b, ""c""\nd",e\r\n1,2,3'), [['a', 'b, "c"\nd', 'e'], ['1', '2', '3']]);
});

test('Zerodha-style workbook', async () => {
  const r = await readFile(open('zerodha-style.xlsx'));
  assert.equal(r.intraday, 1);
  assert.equal(r.fno, 1);
  assert.deepEqual(r.trades.map((t) => [t.name, t.type, t.bought, t.sold, t.cost, t.sale]), [
    ['NEWCO & SONS', 'equity', '2025-05-05', '2025-11-20', 50000, 62000.5],
    ['OLDCO', 'equity', '2017-03-10', '2025-08-14', 20000, 90000],
    ['MIDCO', 'equity', '2022-01-10', '2026-02-02', 40000, 95000],
    ['GOLDETF', 'etf', '2024-01-10', '2025-06-02', 10000, 14000]]);
  assert.equal(r.trades[1].fmv2018, 350);
  assert.equal(r.trades[0].expenses, 5); // STT is not deductible, so it is left out
});

test('Groww-style mutual fund report', async () => {
  const r = await readFile(open('groww-style.xlsx'));
  assert.deepEqual(r.trades.map((t) => [t.type, t.bought, t.sold, t.cost, t.sale]), [['equity', '2023-06-15', '2025-10-10', 20000, 32500], ['debtmf', '2024-02-01', '2025-12-20', 100000, 110000]]);
});

test('US broker file: month-first dates, dollars, vesting-day cost', async () => {
  const r = await readFile(open('us-broker-style.csv'));
  assert.deepEqual(r.trades.map((t) => [t.type, t.currency, t.bought, t.sold, t.cost, t.sale]), [['foreign', 'USD', '2023-03-15', '2025-08-20', 1000, 1500], ['foreign', 'USD', '2024-11-15', '2025-08-20', 2000, 3000]]);
});

test('Form 16 PDF', async () => {
  const r = await readFile(open('form16-style.pdf'));
  assert.equal(r.kind, 'form16');
  assert.equal(r.regime, 'old');
  assert.equal(r.year, '2026-27');
  const v = r.values;
  assert.deepEqual([v.salary, v.perquisites, v.profits, v.lta, v.hra, v.exemptTotal, v.standard, v.profTax, v.income], [3200000, 850000, 0, 40000, 360000, 400000, 50000, 2400, 3597600]);
  assert.deepEqual([v.house, v.c80Total, v.nps1b, v.npsEmployer, v.health, v.tds], [-200000, 150000, 50000, 120000, 22000, 757000]);
});

test('AIS PDF asks for its password, then gives totals', async () => {
  await assert.rejects(readFile(open('ais-style.pdf')), (e) => e.needsPassword && /needs a password/.test(e.message));
  await assert.rejects(readFile(open('ais-style.pdf'), 'wrong'), (e) => e.needsPassword && /did not work/.test(e.message));
  const r = await readFile(open('ais-style.pdf'), 'test-only-password');
  assert.equal(r.kind, 'ais');
  assert.equal(r.year, '2025-26');
  assert.deepEqual(r.totals, { salary: 4050000, deposits: 82000, dividends: 18400, savings: 14250, sales: 261000, purchase: 120000, refundInterest: 1150 });
});

test('files it cannot read give a plain message', async () => {
  await assert.rejects(readFile(new File(['hello'], 'a.docx')), /not supported/);
  await assert.rejects(readFile(new File(['a,b\n1,2'], 'a.csv')), /No table of sales/);
  await assert.rejects(readFile(new File(['PK nonsense'], 'a.xlsx')), /not a valid/);
  await assert.rejects(readFile(new File(['%PDF-1.4 broken'], 'a.pdf')), /could not be read/);
});

// Layouts differ between employers. The same figure must be found in all of them.
const B = ['FORM NO. 16', 'PART B', '(a) Salary as per provisions contained in section 17(1)\t2500000.00', '(b) Value of perquisites under section 17(2)\t0.00'];
const head = 'Summary of amount paid/credited and tax deducted at source thereon in respect of the employee';
const V = {
  plain: [head, 'Q1\tQVAAAAAA\t625000.00\t45000.00\t45000.00', 'Q2\tQVBBBBBB\t1875000.00\t135000.00\t135000.00', 'Total (Rs.)\t2500000.00\t180000.00\t180000.00'],
  noDecimals: [head, 'Q1\tQVAAAAAA\t625000\t45000\t45000', 'Q2\tQVBBBBBB\t1875000\t135000\t135000', 'Total (Rs.)\t2500000\t180000\t180000'],
  oneDecimal: [head, 'Q1\tQVAAAAAA\t625000.0\t45000.0\t45000.0', 'Q2\tQVBBBBBB\t1875000.0\t135000.0\t135000.0', 'Total (Rs.)\t2500000.0\t180000.0\t180000.0'],
  rupeeSign: [head, 'Quarter 1\tQVAAAAAA\t₹ 6,25,000.00\t₹ 45,000.00\t₹ 45,000.00', 'Quarter 2\tQVBBBBBB\t₹ 18,75,000.00\t₹ 1,35,000.00\t₹ 1,35,000.00', 'Total (₹)\t₹ 25,00,000.00\t₹ 1,80,000.00\t₹ 1,80,000.00'],
  labelsBelow: [head, '625000.00\t45000.00\t45000.00', 'Quarter 1\tQVAAAAAA', '1875000.00\t135000.00\t135000.00', 'Quarter 2\tQVBBBBBB', '2500000.00\t180000.00\t180000.00', 'Total (Rs.)'],
  twoColumns: [head, 'Q1\tQVAAAAAA\t45000.00\t45000.00', 'Q2\tQVBBBBBB\t135000.00\t135000.00', 'Total (Rs.)\t180000.00\t180000.00'],
  certifyOnly: ['do hereby certify that a sum of Rs. 180000.00 [Rs. One Lakh Eighty Thousand Only (in words)] has been deducted and a sum of Rs. 180000.00 has been deposited'],
  certifyWrapped: ['do hereby certify that a', 'sum of Rs.180000.00 [Rupees One Lakh Eighty Thousand Only] has been deducted'],
  challanOnly: ['II. DETAILS OF TAX DEDUCTED AND DEPOSITED IN THE CENTRAL GOVERNMENT ACCOUNT THROUGH CHALLAN', '1\t45000.00\t0510002\t07-05-2025\t12345\tF', '2\t135000.00\t0510002\t07-06-2025\t12346\tF', 'Total (Rs.)\t180000.00'],
  form12BA: ['FORM NO. 12BA', '8. Details of tax,-', '(a) Tax deducted from salary of the employee under section 192(1)\t180000', '(b) Tax paid by employer on behalf of the employee under section 192(1A)\t0', '(c) Total tax paid\t180000'],
  payrollPartB: ['19. Net tax payable\t180000.00', '20. Less: Tax deducted at source u/s 192(1)\t180000.00', '21. Balance tax payable/refundable\t0.00'],
  zeroTds: [head, 'Q1\tQVAAAAAA\t625000.00\t0.00\t0.00', 'Q4\tQVBBBBBB\t625000.00\t0.00\t0.00', 'Total (Rs.)\t1250000.00\t0.00\t0.00'],
  tdsLastQuarterOnly: [head, 'Q1\tQVAAAAAA\t625000.00\t0.00\t0.00', 'Q2\tQVAAAAAB\t625000.00\t0.00\t0.00', 'Q4\tQVBBBBBB\t1250000.00\t180000.00\t180000.00', 'Total (Rs.)\t2500000.00\t180000.00\t180000.00'],
};
test('tax deducted is found in many Form 16 layouts', () => {
  for (const [name, lines] of Object.entries(V)) {
    const r = parseForm16([...lines, ...B]);
    assert.equal(r.values.tds, name === 'zeroTds' ? 0 : 180000, name);
    assert.equal(r.values.salary, 2500000, name);
    assert.deepEqual(r.warnings, [], name);
  }
  assert.match(parseForm16(['nothing about it here', ...B]).warnings.join(), /could not be read/);
  assert.match(parseForm16([...V.plain, 'certify that a sum of Rs. 170000.00 [in words] has been deducted', ...B]).warnings.join(), /two different figures.*1,80,000 and 1,70,000/);
});

test('sideways pages, form fields and picture pages', async () => {
  for (const f of ['form16-sideways.pdf', 'form16-fields.pdf']) {
    const r = await readFile(open(f));
    assert.deepEqual([r.values.tds, r.values.salary, r.warnings], [180000, 2500000, []], f);
  }
  const p = await readFile(open('form16-picture.pdf'));
  assert.equal(p.values.tds, undefined);
  assert.match(p.warnings.join(' '), /Page 1 has only a picture/);
});

test('the shareable layout hides names and figures but keeps the form wording', () => {
  const m = maskedLayout(['Name\tASHA EXAMPLE', 'PAN ABCPE1234F', 'Total (Rs.)\t2500000.00\t180000.00', '(a) Salary as per provisions contained in section 17(1)\t25,00,000.00', 'Q1\tQVABCDEF']);
  assert.equal(m, 'xxxx | xxxx xxxxxxx\nxxx xxxxx9999x\nTotal (Rs.) | 9999999.99 | 999999.99\n(a) Salary as per provisions contained in section 17(1) | 99,99,999.99\nQ1 | xxxxxxxx');
});

const P = {
  plain: ['(a) Salary as per provisions contained in section 17(1)\t2500000.00', '(b) Value of perquisites under section 17(2) (as per Form No. 12BA, wherever applicable)\t300000.00', '(c) Profits in lieu of salary under section 17(3)\t0.00', '(d) Total\t2800000.00'],
  singular: ['a) Salary as per provision contained in Sec. 17(1)\t25,00,000.00', 'b) Value of perquisites u/s 17(2)\t3,00,000.00', 'c) Profits in lieu of salary u/s 17(3)\t0.00', 'd) Total\t28,00,000.00'],
  underSection: ['(a) Salary u/s 17(1)\t2500000', '(b) Perquisites u/s 17(2)\t300000', '(c) Profit in lieu of salary u/s 17(3)\t0', '(d) Total\t2800000'],
  noSpaces: ['(a)Salaryasperprovisionscontainedinsection17(1)\t2500000.00', '(b)Valueofperquisitesundersection17(2)\t300000.00', '(c)Profitsinlieuofsalaryundersection17(3)\t0.00', '(d)Total\t2800000.00'],
  brokenWords: ['(a) Sal ary as per provi sions contained in sect ion 17 (1 )\t2500000.00', '(b) Value of perqui sites under section 17( 2)\t300000.00', '(c) Prof its in lieu of salary under section 17(3)\t0.00', '(d) Tot al\t2800000.00'],
  amountInLabel: ['(a) Salary as per provisions contained in', '2500000.00', 'section 17(1)', '(b) Value of perquisites under', '300000.00', 'section 17(2) (as per Form No. 12BA, wherever applicable)', '(c) Profits in lieu of salary under', '0.00', 'section 17(3)', '(d) Total\t2800000.00'],
  amountAbove: ['1. Gross Salary', '2500000.00', '(a) Salary as per provisions contained in section 17(1)', '300000.00', '(b) Value of perquisites under section 17(2)', '0.00', '(c) Profits in lieu of salary under section 17(3)', '2800000.00', '(d) Total'],
  totalOnly: ['1. Gross Salary\t2800000.00', '2. Less: Allowance to the extent exempt under section 10\t0.00', '3. Balance (1-2)\t2800000.00'],
};

test('salary is found in many Part B layouts', () => {
  const A = ['FORM NO. 16', ...V.plain];
  for (const [name, b] of Object.entries(P)) {
    const r = parseForm16([...A, 'PART B', ...b]), v = r.values;
    assert.equal(v.salary + (v.perquisites || 0), 2800000, name);
    if (name !== 'totalOnly') assert.deepEqual([v.salary, v.perquisites, r.warnings], [2500000, 300000, []], name);
    else assert.match(r.warnings.join(), /worked out from the gross total/);
  }
  const wrong = parseForm16([...A, 'PART B', ...P.plain.slice(0, 3), '(d) Total\t2900000.00']);
  assert.match(wrong.warnings.join(), /do not add up/);
  assert.match(parseForm16([...A, 'PART B', '1. Gross Salary']).warnings.join(), /Salary could not be read/);
});

test('Part A on its own is explained, not reported as an error', () => {
  const r = parseForm16(['FORM NO. 16', 'PART A', 'Certificate for tax deducted at source on salary paid to an employee', ...V.plain]);
  assert.deepEqual([r.part, r.warnings, r.values], ['A', [], { tds: 180000 }]);
  assert.match(describeRead(r, rules).notes.join(), /Part B, usually a separate PDF/);
});

test('files from one employer are joined and never counted twice', () => {
  const blank = () => ({ employers: [], deductions: {}, houses: [], other: {}, trades: [], files: [], profile: {} });
  const full = { kind: 'form16', values: { salary: 2500000, tds: 180000 } }, a = { kind: 'form16', values: { tds: 180000 } }, b = { kind: 'form16', values: { salary: 2500000 } };
  const add = (...files) => { const s = blank(); files.forEach((f, i) => applyRead(s, f, i + '.pdf')); return s.employers.map((e) => [e.salary, e.tds]); };
  const T = (f, tan) => ({ ...f, tan }), one = [[2500000, 180000]];
  for (const files of [[a, b], [b, a], [full, a], [full, b], [full, full], [a, a, b], [T(a, 'ABCD12345E'), T(b, 'ABCD12345E')], [T(full, 'ABCD12345E'), T(a, 'ABCD12345E')]]) assert.deepEqual(add(...files), one);
  // Two different employers stay separate
  const other = { kind: 'form16', values: { salary: 900000, tds: 50000 } };
  assert.equal(add(full, other).length, 2);
  assert.equal(add(T(full, 'ABCD12345E'), T(full, 'WXYZ98765K')).length, 2);
  assert.deepEqual(add(T(a, 'ABCD12345E'), T(b, 'WXYZ98765K')), [[undefined, 180000], [2500000, undefined]]);
});

test('AIS: salary listed twice is counted once, and two employers are added up', () => {
  const r = parseAis(['Annual Information Statement (AIS)', 'Financial Year 2025-26',
    '1\tTDS-192\tSalary received (Section 192)\tFIRST LTD (ABCD12345E)\t6\t12,00,000', '2\tTDS-192\tSalary received (Section 192)\tSECOND LTD (WXYZ98765K)\t6\t15,00,000',
    '3\tTDS-Ann.II-SAL\tSalary (TDS Annexure II)\tFIRST LTD (ABCD12345E)\t1\t12,00,000', '4\tTDS-Ann.II-SAL\tSalary (TDS Annexure II)\tSECOND LTD (WXYZ98765K)\t1\t15,20,000',
    '5\tTDS-194\tDividend received (Section 194)\tA LTD (ABCD12345F)\t1\t6,000', '6\tTDS-194K\tIncome from units (Section 194K)\tB FUND (ABCD12345G)\t1\t7,000', '7\tSFT-015\tDividend income (SFT-015)\tA LTD\t1\t6,000']);
  assert.deepEqual(r.totals, { salary: 2720000, dividends: 13000 });
});
