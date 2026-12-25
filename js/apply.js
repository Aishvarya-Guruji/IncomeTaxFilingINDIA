// Describes what was read from a document, and puts it into the return.
import { num, sum } from './engine/util.js';
import { ASSETS } from './engine/capital-gains.js';
import { AIS_LABELS } from './readers/ais.js';

const F16 = {
  salary: 'Salary, section 17(1)', perquisites: 'Perquisites, section 17(2)', profits: 'Profits in lieu of salary, section 17(3)', exemptTotal: 'Exempt allowances (HRA, LTA and others)', profTax: 'Professional tax',
  otherEmployer: 'Salary from another employer, reported to this one', other: 'Other income reported to employer', house: 'House property reported to employer', c80Total: '80C, 80CCC and 80CCD(1)', nps1b: '80CCD(1B), extra NPS', npsEmployer: '80CCD(2), employer’s NPS', health: '80D, health insurance', educationLoan: '80E, education loan', donations: '80G, donations', tds: 'Tax deducted',
};
export function describeRead(read, rules) {
  const warnings = [...(read.warnings || [])], notes = read.notes || [];
  if (read.kind === 'form16') {
    const wrongYear = !!read.year && read.year !== rules.ay;
    if (wrongYear) warnings.unshift(`This Form 16 is for assessment year ${read.year}. This tool is for ${rules.ay}, which has different tax rates, so your refund would come out wrong. Use the Form 16 for ${rules.ay}.`);
    if (!read.year) notes.push(`The year could not be read. Make sure the document says assessment year ${rules.ay}.`);
    return { title: read.part === 'A' ? 'Form 16, Part A' : 'Form 16', warnings, notes, wrongYear, rows: Object.entries(F16).filter(([k]) => num(read.values[k])).map(([k, l]) => [l, read.values[k], k]) };
  }
  if (read.kind === 'ais') {
    if (read.year && read.year !== rules.fy) warnings.push(`This AIS is for financial year ${read.year}, not ${rules.fy}.`);
    return { title: 'Annual Information Statement', warnings, notes, rows: Object.entries(read.totals).map(([k, v]) => [AIS_LABELS[k] || k, v]) };
  }
  if (read.intraday) warnings.push(`${read.intraday} intraday ${read.intraday === 1 ? 'trade was' : 'trades were'} left out. Intraday trading is business income and needs ITR-3.`);
  if (read.fno) warnings.push(`${read.fno} F&O or commodity ${read.fno === 1 ? 'trade was' : 'trades were'} left out. They are business income and need ITR-3.`);
  if (read.skipped) warnings.push(`${read.skipped} ${read.skipped === 1 ? 'row was' : 'rows were'} skipped because a date could not be read.`);
  const by = {};
  for (const t of read.trades) { const k = `${ASSETS[t.type].label}|${t.currency}`; (by[k] ??= []).push(t); }
  return { title: `${read.trades.length} ${read.trades.length === 1 ? 'sale' : 'sales'} from a broker file`, warnings, notes, rows: Object.entries(by).map(([k, l]) => {
    const [label, cur] = k.split('|'), total = sum(l, (t) => num(t.sale));
    return [`${label}: ${l.length} ${l.length === 1 ? 'sale' : 'sales'}`, cur === 'INR' ? Math.round(total) : `${cur} ${total.toLocaleString('en-IN')}`];
  }) };
}

export function applyRead(state, read, name) {
  let note = '';
  if (read.kind === 'form16') {
    const v = read.values, always = num(v.gratuity) + num(v.pension) + num(v.leave);
    const part = {};
    const put = (k, x) => { if (x != null && x !== 0) part[k] = x; };
    put('salary', v.salary); put('perquisites', v.perquisites); put('profits', v.profits); put('profTax', v.profTax); put('tds', v.tds);
    // A Form 16 in the new regime only lists exemptions that the new regime allows.
    if (read.regime === 'new') put('exemptAlways', num(v.exemptTotal) || always); else { put('exemptAlways', always); put('exemptOld', Math.max(0, num(v.exemptTotal) - always)); }
    // What the employer worked out, kept to explain any difference from this return.
    if (part.salary) part.f16 = { year: read.year || '', regime: read.regime || '', taxable: v.taxable ?? null, tax: v.taxPayable ?? null, relief: num(v.relief89), other: num(v.other), house: num(v.house), otherEmployer: num(v.otherEmployer) };
    if (read.tan) part.tan = read.tan;
    // Part A and Part B often come as two files, and people add the same file twice. Files with the
    // same TAN are one job. Without a TAN, join a half to its other half, or to an identical figure.
    const jobs = state.employers, eq = (k, e) => part[k] != null && num(part[k]) === num(e[k]);
    const job = jobs.find((e) => read.tan && e.tan === read.tan)
      || jobs.find((e) => (e.fromForm16 || e.salary || e.tds) && !(read.tan && e.tan) && (part.salary ? !e.salary || eq('salary', e) : !e.tds || eq('tds', e)));
    if (job) Object.assign(job, part); else jobs.push({ name: '', fromForm16: true, ...part });
    const d = state.deductions, fill = (k, x) => { if (num(x) && !num(d[k])) d[k] = num(x); };
    fill('c80', v.c80Total ?? v.c80); fill('nps1b', v.nps1b); fill('npsEmployer', v.npsEmployer); fill('healthSelf', v.health); fill('educationLoan', v.educationLoan); fill('donations', v.donations);
    if (part.salary && num(v.npsEmployer)) d.npsOnForm16 = num(v.npsEmployer);
    const o = state.other;
    if (num(v.other) > 0 && !['savings', 'deposits', 'refundInterest', 'dividends', 'misc'].some((k) => num(o[k]))) { o.misc = num(v.other); o.miscFrom16 = o.misc; }
    if (num(v.house) < 0 && !state.houses.length) state.houses.push({ use: 'self', interest: -v.house });
    note = (part.salary ? 'Salary, deductions' : '') + (part.salary && part.tds ? ' and tax deducted' : part.tds ? 'Tax deducted' : '') + (job ? ', joined to the employer already there' : '');
  } else if (read.kind === 'ais') {
    state.ais = { year: read.year, rows: read.rows, totals: read.totals };
    const filled = [], o = state.other;
    // The AIS gives the breakdown of the other income that was only a lump sum on Form 16.
    if (o.miscFrom16 && num(o.misc) === o.miscFrom16 && ['savings', 'deposits', 'dividends'].some((k) => num(read.totals[k]))) { o.misc = 0; delete o.miscFrom16; }
    for (const [k, label] of [['savings', 'savings interest'], ['deposits', 'deposit interest'], ['refundInterest', 'refund interest'], ['dividends', 'dividends']]) if (num(read.totals[k]) && !num(state.other[k])) { state.other[k] = read.totals[k]; filled.push(label); }
    note = 'Figures to compare with' + (filled.length ? ', and ' + filled.join(', ') : '');
  } else {
    const key = (t) => [t.name, t.bought, t.sold, t.qty, t.sale].join('|');
    const have = new Set(state.trades.map(key));
    const fresh = read.trades.filter((t) => !have.has(key(t)));
    state.trades.push(...fresh);
    if (read.intraday || read.fno) state.profile.fno = true;
    if (fresh.some((t) => t.type === 'foreign')) state.profile.foreignAssets = true;
    const dup = read.trades.length - fresh.length;
    note = `${fresh.length} ${fresh.length === 1 ? 'sale' : 'sales'}${dup ? `, ${dup} already there` : ''}`;
  }
  (state.files ??= []).push({ name, note, regime: read.regime || '' });
  return note;
}
