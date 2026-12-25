// Lays the return out in the order of the portal's schedules, ready to copy.
import { num, sum, round } from './util.js';
import { schedule112A, ASSETS } from './capital-gains.js';
import { holdingValues } from './foreign.js';

export function filingSheet(state, calc, rules) {
  const r = calc.result, p = state.profile, o = state.other || {}, form = calc.form.form;
  if (!form) return [];
  const S = [];
  const sec = (id, name, note, rows, extra = {}) => {
    rows = rows.filter(Boolean);
    if (rows.length || extra.table || extra.always) S.push({ id, name, note, rows, ...extra });
  };
  const row = (ref, label, value, show = num(value) !== 0) => (show ? { ref, label, value } : null);
  const txt = (ref, label, text) => ({ ref, label, text });
  const two = form === 'ITR-2';
  const periods = (v) => v.map((x, i) => ({ label: rules.periods[i].label, value: round(x) }));

  sec('general', two ? 'Part A General' : 'Personal information', 'Your name, PAN, address and bank account are already on the portal. Check them, and pick the bank account for the refund.', [
    txt('', 'Filed under section', { ontime: '139(1), on or before the due date', late: '139(4), after the due date', revised: '139(5), revised return' }[p.filing]),
    p.filing === 'revised' && txt('', 'You will also need', 'The acknowledgement number and date of your original return'),
    txt('', 'Do you wish to opt out of the new tax regime?', r.regime === 'old' ? 'Yes' : 'No'),
    two && txt('', 'Residential status', { ROR: 'Resident', RNOR: 'Resident but not ordinarily resident' }[p.residency]),
    p.director && txt('', 'Director in a company', 'Yes. Keep the company name, PAN and your DIN ready'),
    p.unlisted && txt('', 'Held unlisted equity shares', 'Yes. Keep the company name, PAN, number of shares and cost ready'),
  ]);

  const sal = r.salary, emp = state.employers || [];
  const exempt = sum(emp, (e) => num(e.exemptAlways) + (r.regime === 'old' ? num(e.exemptOld) : 0));
  if (sal.gross) sec('salary', two ? 'Schedule Salary' : 'Gross total income: salary', emp.length > 1 ? 'Add each employer separately. These are the figures for each.' : 'Your employer’s name, address and TAN are on Form 16.', [
    ...emp.flatMap((e, i) => { const n = emp.length > 1 ? ` (${e.name || 'employer ' + (i + 1)})` : ''; return [e.tan && txt('', 'TAN of employer' + n, e.tan), row('1a', 'Salary, section 17(1)' + n, num(e.salary)), row('1b', 'Perquisites, section 17(2)' + n, num(e.perquisites)), row('1c', 'Profits in lieu of salary, section 17(3)' + n, num(e.profits))]; }),
    row('2', 'Total gross salary', sal.gross), row('3', 'Allowances exempt under section 10', exempt), row('4', 'Net salary', sal.net),
    row('5a', 'Standard deduction, section 16(ia)', sal.standard), row('5c', 'Professional tax, section 16(iii)', sal.profTax), row('6', 'Income from salary', sal.income),
  ]);

  const houses = r.house.rows;
  if (houses.length) sec('house', two ? 'Schedule House Property' : 'Gross total income: house property', 'The address and, for a loan, the lender’s details are also needed.', houses.flatMap((h, i) => {
    const n = houses.length > 1 ? `House ${i + 1}: ` : '';
    return [txt('', n + 'type', h.use === 'let' ? 'Let out' : 'Self-occupied'),
      ...(h.use === 'let' ? [row('1a', n + 'gross rent', num(h.rent)), row('1c', n + 'tax paid to local authorities', num(h.municipalTax)), row('1f', n + 'annual value', h.annual), row('1g', n + '30% of annual value', h.standard)] : []),
      row('1h', n + 'interest on borrowed capital', h.interest), row('1k', n + 'income', h.income, true)];
  }));

  if (two) {
    const net = [...calc.cg.items].sort((a, b) => (a.item < b.item ? -1 : 1));
    for (const it of net.filter((x) => x.item !== 'VDA')) {
      const names = { A2: 'Short-term: listed shares and equity funds with STT paid', A5: 'Short-term: other assets', B2: 'Long-term: listed bonds', B3: 'Long-term: listed shares and equity funds (section 112A)', B8: 'Long-term: other assets' };
      sec('cg-' + it.item, `Schedule Capital Gains, ${it.item}`, `${names[it.item]}. ${it.count} ${it.count === 1 ? 'sale' : 'sales'}.${it.item === 'B3' ? ' The portal fills this from Schedule 112A.' : ''}`,
        it.item === 'B3' ? [row('B3', 'Gain under section 112A', it.gain, true)] : [
          row(it.item + ' a', it.item === 'A5' || it.item === 'B8' ? 'Full value of consideration (other than unquoted shares)' : 'Full value of consideration', it.sale, true),
          row('b i', 'Cost of acquisition without indexation', it.cost), row('b iii', 'Expenditure in connection with transfer', it.expenses), row('', 'Gain', it.gain, true)]);
    }
    const setoffs = r.log.filter((l) => /This year/.test(l.loss));
    if (setoffs.length) sec('cg-E', 'Schedule Capital Gains, table E', 'The portal sets off this year’s losses itself. Check that it agrees.', setoffs.map((l) => row('E', `${l.loss} against ${POTS[l.against]}`, l.amount)));
    const kinds = Object.entries(r.periods).filter(([, v]) => sum(v) > 0);
    if (kinds.length) sec('cg-F', 'Schedule Capital Gains, table F', 'When the gains arose. After losses.', [], { table: { head: ['Period', ...kinds.map(([k]) => PERIOD_NAMES[k])], rows: rules.periods.map((q, i) => [q.label, ...kinds.map(([, v]) => round(v[i]))]) } });
    const lt = schedule112A(calc.cg.used);
    if (lt.length) sec('112A', 'Schedule 112A', 'Upload the CSV file, or type these rows. Shares bought after 31 January 2018 go in one combined row.', [], { csv: true, table: { head: ['Bought', 'ISIN', 'Name', 'Sale value', 'Cost used', 'Expenses', 'Gain'], rows: lt.map((x) => [x[0] === 'BE' ? 'Until 31 Jan 2018' : 'After 31 Jan 2018', x[1], x[2], x[5], x[6], x[11], x[13]]) } });
    const vda = calc.cg.used.filter((x) => x.bucket === 'vda');
    if (vda.length) sec('vda', 'Schedule VDA', 'One row for each sale. Losses count as nil. Head: Capital Gain.', [], { table: { head: ['Bought', 'Sold', 'Cost', 'Sale value', 'Income'], rows: vda.map((x) => [x.trade.bought, x.trade.sold, x.cost, x.sale, Math.max(0, x.gain)]) } });
  } else if (calc.cg.net.lt112A) {
    const a = calc.cg.items.find((x) => x.bucket === 'lt112A');
    sec('112A', 'Long-term capital gains, section 112A', 'Within the ₹1.25 lakh exemption, so no tax is due.', [row('', 'Total sale consideration', a.sale), row('', 'Total cost of acquisition', a.cost + a.expenses), row('', 'Long-term capital gain', a.gain)]);
  }

  const os = r.other;
  const divP = (o.dividendPeriods || []).map(num);
  sec('other', two ? 'Schedule Other Sources' : 'Gross total income: other sources', '', [
    row('1a', 'Dividends, gross', os.dividends + os.foreignDividends), row('1b i', 'Interest from savings accounts', os.savings), row('1b ii', 'Interest from deposits', os.deposits + os.foreignInterest),
    row('1b iii', 'Interest on income tax refund', os.refundInterest), row('1e', 'Any other income', os.misc)], sum(divP) ? { table: { head: ['Dividends received', 'Amount'], rows: periods(divP).map((x) => [x.label, x.value]) } } : {});

  if (two) {
    const cy = r.log.filter((l) => l.loss === 'House property loss');
    sec('cyla', 'Schedule CYLA', 'House property loss set off this year.', cy.map((l) => row('', `Against ${POTS[l.against]}`, l.amount)));
    const bf = r.log.filter((l) => /^Earlier/.test(l.loss));
    sec('bfla', 'Schedule BFLA', 'Losses from earlier years. The portal suggests an order; this one gives the lowest tax, and you can edit it there.', bf.map((l) => row('', `${l.loss} against ${POTS[l.against]}`, l.amount)));
    const c = r.carryForward;
    sec('cfl', 'Schedule CFL', 'Losses to carry forward to later years. Enter each earlier year’s loss with the date that return was filed.', [row('', 'House property loss', c.house), row('', 'Short-term capital loss', c.shortTerm), row('', 'Long-term capital loss', c.longTerm)]);
  }

  sec('via', two ? 'Schedule VI-A' : 'Total deductions', r.regime === 'old' ? 'Policy numbers, lender or donee details may be asked for each one.' : 'Few deductions are allowed in the new regime.', r.deductions.lines.map((l) => row(l.section, l.label, l.allowed)));

  if (two) {
    const special = [['111A', 'Short-term, listed equity, 20%', r.pots.st20, r.tax.parts.st20], ['112', 'Long-term, other assets, 12.5%', r.pots.lt112, r.tax.parts.lt112], ['112A', 'Long-term, listed equity, 12.5%', r.pots.lt112A, r.tax.parts.lt112A], ['115BBH', 'Crypto, 30%', r.vda, r.tax.parts.vda]].filter((x) => x[2]);
    if (special.length) sec('si', 'Schedule SI', 'Filled in by the portal. Check that it agrees.', [], { table: { head: ['Section', 'Income', 'Amount', 'Tax'], rows: special } });
  }
  const ex = state.exempt || {};
  sec('ei', two ? 'Schedule EI' : 'Exempt income', 'Not taxed, but reported.', [row('', 'Interest on PPF and other exempt interest', num(ex.interest)), row('', 'Other exempt income', num(ex.other))]);

  if (two) {
    if (r.relief.lines.length) sec('fsi', 'Schedules FSI and TR', 'For each country. You also need your taxpayer number there, and Form 67. Section 90 applies to countries with a tax treaty, such as the US.', [], { table: { head: ['Head of income', 'Income abroad', 'Tax paid there', 'Indian tax', 'Relief'], rows: r.relief.lines.map((l) => [l.head, l.income, l.paid, l.indian, l.relief]) } });
    const f = state.foreign || {};
    if ((f.accounts || []).length) sec('fa2', 'Schedule FA, table A2', 'Foreign brokerage accounts in calendar year 2025. The account number is needed too.', [], { table: { head: ['Country', 'Institution', 'Address', 'ZIP', 'Opened', 'Highest balance', 'Balance on 31 Dec', 'Amount credited'], rows: f.accounts.map((a) => [a.country, a.name, a.address, a.zip, a.opened, num(a.peak), num(a.closing), num(a.credited)]) } });
    if ((f.holdings || []).length) sec('fa3', 'Schedule FA, table A3', 'Foreign shares held at any time in calendar year 2025.', [], { table: { head: ['Country', 'Entity', 'Address', 'ZIP', 'Nature', 'Acquired', 'Initial value', 'Highest value', 'Value on 31 Dec', 'Dividends', 'Sale proceeds'], rows: f.holdings.map((h) => { const v = holdingValues(h, state, rules); return [h.country, h.name, h.address, h.zip, h.nature, h.acquired, v.initial, v.peak, v.closing, v.income, v.proceeds]; }) } });
    if (r.totalIncome > rules.scheduleALAbove) sec('al', 'Schedule AL', 'List your assets and liabilities at cost on 31 March 2026.', [], { always: true });
  }

  sec('ti', two ? 'Part B-TI: total income' : 'Total income', 'Filled in by the portal. Check that it agrees.', [
    row('', 'Gross total income', r.gross, true), row('', 'Deductions', r.deductions.allowed), row('', 'Total income', r.totalIncome, true)]);
  const paid = r.paid;
  sec('paid', 'Tax paid', 'The portal fills these from Form 26AS. Check each one.', [row('', 'Tax deducted from salary', paid.salary), row('', 'Tax deducted from other income', paid.other), row('', 'Tax collected (TCS)', paid.tcs), row('', 'Advance tax', paid.advance), row('', 'Self-assessment tax', paid.self)]);
  sec('tti', two ? 'Part B-TTI: tax' : 'Total tax liability', 'Compare with the portal before you submit. Interest, if any, is added there.', [
    row('', 'Tax before rebate', r.tax.before, true), row('', 'Rebate, section 87A', r.tax.rebate), row('', 'Surcharge', r.tax.surcharge), row('', 'Health and education cess', r.tax.cess),
    row('', 'Foreign tax credit', r.relief.total), row('', 'Late filing fee, section 234F', r.lateFee), row('', 'Tax already paid', paid.total), row('', r.net < 0 ? 'Refund' : 'Tax to pay', Math.abs(r.net), true)]);
  return S;
}
const POTS = { salary: 'salary', house: 'house property income', other: 'other income', stSlab: 'short-term gains at slab rates', st20: 'short-term gains at 20%', lt112: 'long-term gains on other assets', lt112A: 'long-term gains on listed equity' };
const PERIOD_NAMES = { st20: 'Short-term 20%', stSlab: 'Short-term slab rate', lt112A: 'Long-term 112A', lt112: 'Long-term other', vda: 'Crypto' };
export { ASSETS };

export function sheetAsText(sections, title) {
  const f = (v) => (typeof v === 'number' ? v.toLocaleString('en-IN') : v ?? '');
  return [title, '', ...sections.flatMap((s) => [s.name, ...(s.note ? [s.note] : []), ...s.rows.map((r) => `  ${r.ref ? r.ref + '  ' : ''}${r.label}: ${r.text ?? f(r.value)}`),
    ...(s.table ? [s.table.head.join(' | '), ...s.table.rows.map((x) => x.map(f).join(' | '))].map((x) => '  ' + x) : []), ''])].join('\n');
}
