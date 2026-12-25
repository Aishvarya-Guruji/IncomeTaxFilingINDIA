// Reads the summary rows of an Annual Information Statement PDF.
import { num } from './tables.js';

const CODE = /\b((?:TDS|TCS|SFT|EXC|OTH|ITC|FRM)\s?-\s?(?:Ann\.?\s?I{1,2}(?:\s?-\s?[A-Z]+)?|[0-9A-Z]+)(?:\s?\([A-Z0-9 ]+\)|-[A-Z]{2,5})?)/;
const KINDS = [
  ['refundInterest', /interest.{0,40}refund|refund.{0,40}interest/i],
  ['savings', /saving/i],
  ['deposits', /interest/i],
  ['dividends', /dividend/i],
  ['salary', /salary/i],
  ['purchase', /purchase/i],
  ['sales', /sale of|off market debit|redemption/i],
  ['rent', /\brent\b/i],
  ['remittance', /remittance/i],
  ['crypto', /virtual digital/i],
];
// Section numbers are more reliable than the description, which can wrap across lines.
const BY_CODE = [
  ['salary', /^TDS-(?:192|Ann)/i], ['deposits', /^TDS-194A|^SFT-0?16\((TD|RD|OT)/], ['savings', /^SFT-0?16\(SB/], ['dividends', /^TDS-194K?$|^SFT-0?15/],
  ['rent', /^TDS-194-?I/], ['crypto', /^TDS-194S/], ['cash', /^TDS-194N/],
];
export const AIS_LABELS = {
  salary: 'Salary', dividends: 'Dividends', savings: 'Savings account interest', deposits: 'Deposit and other interest', refundInterest: 'Interest on tax refund',
  sales: 'Sale of shares and mutual fund units', purchase: 'Purchases of shares and units', rent: 'Rent received', remittance: 'Money sent abroad', crypto: 'Crypto transfers', cash: 'Cash withdrawals with tax deducted (194N)', other: 'Other',
};

export function parseAis(lines) {
  const all = lines.join('\n');
  if (!/annual information statement/i.test(all) && lines.filter((l) => CODE.test(l)).length < 2) return null;
  const rows = [];
  lines.forEach((line, i) => {
    const m = line.match(CODE);
    if (!m) return;
    // A summary row starts with its serial number and the code, and ends with "count amount".
    if (line.slice(0, m.index).replace(/[\d\s.]/g, '')) return;
    let text = line;
    const tail = /(?:^|[\s\t])(\d{1,5})[\s\t]+(\d[\d,]*(?:\.\d{1,2})?)$/;
    for (let k = i + 1; !tail.test(text.trim()) && k < Math.min(lines.length, i + 5); k++) {
      if (CODE.test(lines[k]) && !lines[k].slice(0, lines[k].match(CODE).index).replace(/[\d\s.]/g, '')) break;
      text += '\t' + lines[k];
    }
    const t = text.trim().match(tail);
    if (!t) return;
    const body = text.slice(m.index + m[1].length, text.trim().length - t[0].length + 1).replace(/\s+/g, ' ').trim();
    const code = m[1].replace(/\s/g, '');
    const kind = (BY_CODE.find(([, re]) => re.test(code)) || KINDS.find(([, re]) => re.test(body)))?.[0] || 'other';
    rows.push({ code, text: body, kind, count: num(t[1]), amount: num(t[2]) });
  });
  const totals = {};
  // The same interest or dividend can appear under both TDS and SFT, and the same salary under both
  // section 192 and Annexure II, so take the larger, not the sum.
  const by = {};
  for (const r of rows) ((by[r.kind] ??= {})[r.kind === 'salary' ? r.code : r.code.slice(0, 3)] ??= []).push(r.amount);
  for (const [k, sources] of Object.entries(by)) totals[k] = Math.max(...Object.values(sources).map((a) => a.reduce((x, y) => x + y, 0)));
  const year = all.match(/(?:financial\s+year|F\.?Y\.?)\s*:?\s*(20\d\d\s*-\s*\d\d)/i)?.[1].replace(/\s/g, '') || '';
  return rows.length ? { kind: 'ais', rows, totals, year } : { kind: 'ais', rows, totals, year, warnings: ['No summary rows were found in this AIS.'] };
}
