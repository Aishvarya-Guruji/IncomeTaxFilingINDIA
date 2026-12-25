// Picks the figures out of a Form 16. Employers' layouts differ in wording, spacing
// and line breaks, so labels are matched on letters and digits alone, and the
// form's own totals are used to check that each figure went to the right row.
import { num } from './tables.js';

const AMOUNT = /(?<![\d.(])-?\d[\d,]*\.\d{1,2}(?![\d.]*\d)/g;
// Some payroll systems print whole rupees. Those are only trusted at the end of a line.
const WHOLE = /(?<=[\s₹])-?(?:\d{1,3}(?:,\d{2,3})+|\d{4,9}|0)(?=\s*$)/gm;

// Labels as they look with everything but letters and digits taken out: "section 17(1)" is "section171".
const ROWS = [
  ['gross', /1grosssalary|grosssalary(?!received)/],
  ['salary', /(?:salary|salaries)(?:as)?(?:per|under|us|u)[a-z]{0,40}171|salary171/],
  ['perquisites', /(?:valueof)?perquisites?[a-z]{0,40}172/],
  ['profits', /profits?inlieu[a-z]{0,40}173|profits?inlieuofsalary/],
  ['otherEmployer', /reportedtotalamountofsalaryreceivedfromother/],
  ['exemptHead', /allowances?(?:tothe)?extentexempt[a-z]{0,20}(?:10)?/],
  ['lta', /travelconcession|leavetravel/],
  ['gratuity', /deathcumretirementgratuity|gratuity[a-z]{0,14}1010/],
  ['pension', /commutedvalueofpension|commutedpension/],
  ['leave', /cashequivalentofleavesalary|leaveencashment/],
  ['hra', /houserentallowance/],
  ['otherAllowances', /otherspecialallowances/],
  ['-', /amountofanyotherexemption/],
  ['otherExempt', /totalamountofanyotherexemption/],
  ['exemptTotal', /totalamountofexemptionclaimed/],
  ['current', /totalamountofsalaryreceivedfromcurrent|3balance12/],
  ['-', /deductionsundersection164|lessdeductions?undersection16/],
  ['standard', /standarddeduction/],
  ['entertainment', /entertainmentallowance/],
  ['profTax', /taxonemployment|professionaltax/],
  ['section16', /totalamountofdeductionsundersection16|aggregateof4a/],
  ['income', /incomechargeableunder(?:the)?headsalar/],
  ['-', /anyotherincomereported/],
  ['house', /incomeoradmissibleloss[a-z]{0,8}houseproperty|incomefromhouseproperty/],
  ['other', /incomeunder(?:the)?headothersources/],
  ['-', /totalamountofotherincomereported/],
  ['-', /grosstotalincome/],
  ['-', /deductionsunderchaptervi/],
  ['c80', /(?:deductioninrespectof)?lifeinsurancepremia/],
  ['ccc', /contributiontocertainpensionfunds/],
  ['ccd1', /contributionbytaxpayerto(?:notified)?pension/],
  ['c80Total', /totaldeductionundersection80c80ccc/],
  ['nps1b', /amountpaiddepositedto(?:notified)?pension/],
  ['npsEmployer', /contributionbyemployerto(?:notified)?pension/],
  ['health', /healthinsurancepremia/],
  ['educationLoan', /loantakenforhighereducation/],
  ['-', /agnipath|agniveer/],
  ['donations', /totaldeductioninrespectofdonations/],
  ['savingsInterest', /interestondepositsinsavings/],
  ['-', /amountdeductibleunderanyother/],
  ['-', /aggregateofdeductibleamount/],
  ['taxable', /totaltaxableincome/],
  ['-', /taxontotalincome/],
  ['-', /rebateundersection87a/],
  ['-', /surchargewhereverapplicable/],
  ['-', /healthandeducationcess/],
  ['taxTotal', /taxpayable(?=1)/],
  ['relief89', /reliefundersection89/],
  ['taxPayable', /nettaxpayable/],
  ['-', /statementshowingparticularsofperquisites|certifythat/],
];

// Text with the amounts lifted out, reduced to letters and digits, keeping where each one was.
function condense(text) {
  const found = [], taken = new Uint8Array(text.length);
  const take = (re, whole) => { for (const m of text.matchAll(re)) if (!taken[m.index]) { found.push({ at: m.index, value: num(m[0]), whole }); taken.fill(1, m.index, m.index + m[0].length); } };
  take(AMOUNT, false); take(WHOLE, true);
  let plain = ''; const where = [];
  for (let i = 0; i < text.length; i++) if (!taken[i] && /[a-z0-9]/i.test(text[i])) { plain += text[i].toLowerCase(); where.push(i); }
  return { plain, where, amounts: found.sort((a, b) => a.at - b.at) };
}

function findRows({ plain, where }) {
  const hits = [];
  for (const [key, re] of ROWS) for (const m of plain.matchAll(new RegExp(re.source, 'g'))) hits.push({ key, a: m.index, b: m.index + m[0].length });
  // Where labels overlap keep the longer: "total amount of any other exemption" contains "amount of any other exemption".
  const rows = hits.filter((h) => !hits.some((o) => o !== h && o.a < h.b && h.a < o.b && (o.b - o.a > h.b - h.a || (o.b - o.a === h.b - h.a && hits.indexOf(o) < hits.indexOf(h)))));
  rows.sort((x, y) => x.a - y.a);
  // Row "(d) Total" has too plain a name to search for, so it is taken as the first total after row (c).
  const c = rows.findIndex((r) => r.key === 'profits');
  if (c >= 0) { const t = plain.indexOf('total', rows[c].b); if (t >= 0 && t < (rows[c + 1]?.a ?? rows[c].b + 160)) rows.splice(c + 1, 0, { key: 'total', a: t, b: t + 5 }); }
  return rows.map((r) => ({ key: r.key, start: where[r.a], end: where[r.b - 1] + 1 }));
}

// Gives each amount to a row. `above` is for layouts where the amount sits higher than its label.
function assign(rows, amounts, above) {
  const v = {};
  rows.forEach((r, i) => {
    if (r.key === '-' || v[r.key] != null) return;
    const from = above ? rows[i - 1]?.end ?? r.start - 200 : r.start, to = above ? r.end : rows[i + 1]?.start ?? r.end + 400;
    const mine = amounts.filter((x) => x.at >= from && x.at < to), exact = mine.filter((x) => !x.whole);
    // Where a row shows gross and deductible amounts, the deductible one is last.
    const pick = (exact.length ? exact : mine).at(-1);
    if (pick) v[r.key] = pick.value;
  });
  return v;
}

const same = (a, b) => Math.abs(a - b) <= 1;
// The sums printed on the form: [passed, checked].
function sums(v) {
  const n = (k) => v[k] || 0, tests = [];
  if (v.total != null && v.salary != null) tests.push(same(n('salary') + n('perquisites') + n('profits'), v.total));
  if (v.section16 != null && v.standard != null) tests.push(same(n('standard') + n('entertainment') + n('profTax'), v.section16));
  if (v.total != null && v.current != null) tests.push(same(v.total - (v.exemptTotal ?? n('exemptHead')), v.current));
  if (v.income != null && v.current != null && v.section16 != null) tests.push(same(v.current + n('otherEmployer') - v.section16, v.income));
  return [tests.filter(Boolean).length, tests.length];
}

// Tax deducted is stated in several places, and layouts differ between employers.
// Look in each, most reliable first, and compare them with one another.
function findTds(text) {
  const between = (from, to, max) => {
    const m = text.match(from);
    if (!m) return '';
    const rest = text.slice(m.index + m[0].length, m.index + m[0].length + max), end = rest.search(to);
    return end < 0 ? rest : rest.slice(0, end);
  };
  const same = (a, b) => Math.abs(a - b) <= 1;
  const add = (list, i) => list.reduce((t, x) => t + x[i], 0);
  const found = [];

  // 1. The quarterly summary: paid, deducted, deposited. The last row is the total.
  const summary = between(/summary\s+of\s+(?:the\s+)?(?:amount|tax)[\s\S]{0,140}?(?:employee|deductee|thereon)/i, /details\s+of\s+tax\s+deducted|certify\s+that|verification|part\s*-?\s*b\b/i, 3000);
  if (summary) {
    // Drop the quarter labels and receipt numbers so only amounts are left.
    const plain = summary.replace(/\bQ(?:uarter)?\s*-?\s*[1-4]\b/gi, ' ').replace(/\b(?=\w*[A-Z])\w{5,}\b/g, ' ').replace(/section\s+\d+|\(\s*\d\s*\)/gi, ' ');
    let n = (plain.match(AMOUNT) || plain.match(/(?<=[\s₹])-?(?:\d{1,3}(?:,\d{2,3})+|\d{4,9}|0)(?=\s|$)/g) || []).map(num);
    const columns = [3, 2].find((c) => {
      if (n.length < 2 * c || n.length % c) return false;
      const rows = []; for (let i = 0; i < n.length; i += c) rows.push(n.slice(i, i + c));
      const last = rows.pop();
      return last.every((x, i) => same(x, add(rows, i)));
    });
    const total = summary.match(/total\b[^\d\n]*\n?[^\d\n]*([\s\S]{0,120})/i)?.[1];
    const after = total ? (total.match(AMOUNT) || []).map(num) : [];
    if (columns) found.push(n.at(-(columns - 1)));
    else if (after.length >= 3) found.push(after[1]);
    else if (n.length === 3) found.push(n[1]);
    else if (n.length && n.length % 3 === 0) { let t = 0; for (let i = 1; i < n.length; i += 3) t += n[i]; found.push(t); }
  }
  const money = String.raw`(?:rs\.?|inr|₹)?\s*(-?\d[\d,]*(?:\.\d{1,2})?)`;
  const first = (re) => { const m = text.match(re); if (m) found.push(num(m[1])); };
  // 2. The signed statement: "certify that a sum of Rs. … has been deducted".
  first(new RegExp(String.raw`certify\s+that\s+(?:a\s+|the\s+)?sum\s+of\s*${money}`, 'i'));
  // 3. The total of the challan table.
  const challan = between(/details\s+of\s+tax\s+deducted\s+and\s+deposited[\s\S]{0,80}?through\s+challan/i, /certify\s+that|verification|part\s*-?\s*b\b/i, 6000).match(/total\s*\(?\s*(?:rs\.?|₹)?\s*\)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?=\s)/i);
  if (challan) found.push(num(challan[1]));
  // 4. Form 12BA, and the last lines of some employers' Part B.
  first(new RegExp(String.raw`tax\s+deducted\s+from\s+(?:the\s+)?salary\s+of\s+the\s+employee(?:\s+(?:under\s+section|u\/s)\s*192\s*(?:\(\s*1\s*\))?)?[\s:.-]*${money}`, 'i'));
  first(new RegExp(String.raw`^\s*(?:\(?\w{1,3}[.)]\s*)?(?:less\s*:?\s*)?(?:total\s+)?(?:tax\s+deducted\s+at\s+source|tds)(?:\s+(?:under\s+section|u\/s)\s*192\s*(?:\(\s*1\s*\))?|\s+on\s+salary|\s+\(?[a-e]\)?|\s+till\s+date)?[ \t:.-]+${money}(?=\s*$)`, 'im'));

  if (!found.length) return null;
  const value = found[0], differs = found.slice(1).find((x) => !same(x, value));
  return { value, differs };
}

// The assessment year, as printed or worked out from the financial year or period of employment.
function findYear(text) {
  const ay = (from) => `${from}-${String(from + 1).slice(2)}`;
  const pair = (label) => { const m = text.match(new RegExp(label + String.raw`[\s\S]{0,500}?\b(20\d\d)\s*[-–\/]\s*(?:20)?(\d\d)\b(?!\s*[-\/]\s*\d)`, 'i')); return m && Number(m[2]) === (Number(m[1]) + 1) % 100 ? Number(m[1]) : 0; };
  const a = pair(String.raw`assessment\s+year`), f = pair(String.raw`financial\s+year`);
  if (a) return ay(a);
  if (f) return ay(f + 1);
  // "01-Apr-2025 … 31-Mar-2026": use the latest date in the period with the employer.
  const p = text.match(/period\s+with\s+the\s+employer[\s\S]{0,500}?\d{1,2}[-\/ .](\w{2,3})[-\/ .](20\d\d)/i);
  if (!p) return '';
  const month = /^\d+$/.test(p[1]) ? Number(p[1]) : 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(p[1].toLowerCase()) / 3 + 1;
  return ay(month >= 4 ? Number(p[2]) + 1 : Number(p[2]));
}

export function parseForm16(lines) {
  const text = lines.join('\n').replace(/\t/g, ' '), body = condense(text), { plain } = body;
  const hasSalaryPart = /1grosssalary|grosssalary|(?:section|sec|us)171|headsalaries|chaptervia/.test(plain);
  if (!/form(?:no)?16(?!\d)/.test(plain) && !/(?:section|sec|us)171/.test(plain)) return null;
  const out = { kind: 'form16', warnings: [], notes: [] };

  const rows = findRows(body), below = assign(rows, body.amounts, false), above = assign(rows, body.amounts, true);
  const [good] = sums(below), [goodAbove] = sums(above);
  const v = out.values = goodAbove > good ? above : below;
  const [passed, checked] = sums(v);
  if (checked && passed < checked) out.warnings.push('The salary figures do not add up to the totals on the form, so one may have been read wrongly. Compare each one with the document.');

  if (v.salary == null) {
    // No row for section 17(1): use the gross total, or work back from the net figure.
    const total = v.total ?? v.gross ?? (v.current != null ? v.current + (v.exemptTotal ?? v.exemptHead ?? 0) : null);
    if (total) { v.salary = total - (v.perquisites || 0) - (v.profits || 0); out.warnings.push('The section 17(1) figure was not shown on its own, so salary was worked out from the gross total. Compare it with the document.'); }
  }
  if (v.taxPayable == null && v.taxTotal != null) v.taxPayable = v.taxTotal;
  if (v.exemptTotal == null && v.exemptHead) v.exemptTotal = v.exemptHead;

  const tds = findTds(text);
  if (tds) { v.tds = tds.value; if (tds.differs) out.warnings.push(`This document shows two different figures for tax deducted: ${tds.value.toLocaleString('en-IN')} and ${tds.differs.toLocaleString('en-IN')}. Check which one is right.`); }

  out.year = findYear(text);
  const opt = plain.match(/optingoutoftaxationus115bac(?:1a)?(yes|no)/)?.[1];
  out.regime = opt ? (opt === 'yes' ? 'old' : 'new') : '';
  // The employer's TAN tells whether two files belong to the same job. (A PAN has five letters first, a TAN four.)
  out.tan = text.match(/\b[A-Z]{4}\d{5}[A-Z]\b/)?.[0] || '';
  for (const k of Object.keys(v)) if (v[k] == null) delete v[k];
  out.found = Object.keys(v).length;

  if (v.salary == null) {
    if (hasSalaryPart || !tds) out.warnings.push('Salary could not be read from this file. Type it in below. It is in Part B, line 1(a), section 17(1).');
    else { out.part = 'A'; out.notes.push('This file is Part A, which shows only the tax deducted. Your salary is in Part B, usually a separate PDF. Add that too and the two are joined.'); }
  }
  if (v.tds == null) out.warnings.push('Tax deducted could not be read from this file. Type it in below. It is the total in Part A.');
  return out.found ? out : null;
}
