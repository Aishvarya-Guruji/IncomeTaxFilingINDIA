// Compares the return with the AIS and points out what still needs attention.
// Levels: 'fix' must be sorted out, 'look' is worth checking, 'note' is for information.
import { num, sum, inr, pos, round10 } from './util.js';
import { taxOnIncome } from './tax.js';
import { ratesNeeded, holdingsFromTrades } from './foreign.js';

const near = (a, b) => Math.abs(a - b) <= Math.max(10, b * 0.001);

export function compareWithAis(state, result) {
  const t = state.ais?.totals;
  if (!t) return [];
  const o = state.other || {};
  const indian = (state.trades || []).filter((x) => (x.currency || 'INR') === 'INR' && x.type !== 'crypto');
  const line = (key, label, mine) => ({ key, label, ais: t[key] || 0, mine, ok: near(mine, t[key] || 0) });
  return [
    line('salary', 'Salary, before exemptions', sum(state.employers || [], (e) => num(e.salary) + num(e.perquisites) + num(e.profits))),
    line('savings', 'Savings account interest', num(o.savings)),
    line('deposits', 'Deposit and other interest', num(o.deposits)),
    line('refundInterest', 'Interest on tax refund', num(o.refundInterest)),
    line('dividends', 'Dividends from Indian companies', num(o.dividends)),
    line('sales', 'Sale of shares and mutual fund units', sum(indian, (x) => num(x.sale))),
    line('rent', 'Rent received', sum((state.houses || []).filter((h) => h.use === 'let'), (h) => num(h.rent))),
    line('crypto', 'Crypto transfers', sum((state.trades || []).filter((x) => x.type === 'crypto'), (x) => num(x.sale))),
  ].filter((x) => x.ais || x.mine);
}

// Sets the employer's own calculation beside this return. The two should agree
// unless something here explains the gap.
export function compareWithForm16(state, calc, rules) {
  const jobs = (state.employers || []).filter((e) => e.f16);
  if (jobs.length !== 1) return null;
  const e = jobs[0], f = e.f16, r = calc.result, reasons = [], problems = [];
  if (f.year && f.year !== rules.ay) problems.push({ title: `Your Form 16 is for another year (${f.year})`, text: `This tool uses the tax rates for assessment year ${rules.ay}. Remove this employer and add the Form 16 for ${rules.ay}.`, step: 'income' });
  else if (f.tax != null && f.taxable && f.regime && !f.relief && r.totalIncome <= rules.highestSupportedIncome) {
    // Work the employer's own figures again. If this year's rates do not give the tax on the form, something is off.
    const again = taxOnIncome({ rules, regime: f.regime, age: state.profile.age, resident: state.profile.residency !== 'NR', totalIncome: round10(f.taxable) }).total;
    if (Math.abs(again - f.tax) > Math.max(100, f.tax * 0.005)) problems.push({ title: 'The tax on your Form 16 does not fit this year’s rates', text: `On ${inr(f.taxable)} in the ${f.regime} regime, this year’s rates give ${inr(again)}, but the form shows ${inr(f.tax)}. The form may be for another year, or a figure was read wrongly. Compare it with the document.`, step: 'income' });
  }
  const gross = (x) => num(x.salary) + num(x.perquisites) + num(x.profits), o = state.other || {};
  const elsewhere = sum((state.employers || []).filter((x) => x !== e), gross);
  if (f.otherEmployer > elsewhere * 1.05 + 10) problems.push({ title: 'Salary from your other employer is missing', text: `Your employer also taxed ${inr(f.otherEmployer)} that you earned elsewhere this year, and it is not in this return. Add that employer’s Form 16.`, step: 'income' });
  const reported = num(o.savings) + num(o.deposits) + num(o.refundInterest) + num(o.dividends) + num(o.misc);
  if (f.other > reported + 10) problems.push({ title: 'Other income is missing', text: `You reported ${inr(f.other)} of other income to your employer, and this return has ${inr(reported)}.`, step: 'income' });
  if (f.house > 0 && r.house.total < f.house - 10) problems.push({ title: 'Rent income is missing', text: `You reported ${inr(f.house)} of income from a house to your employer. Add the house on the Income step.`, step: 'income' });

  const ours = r.afterRelief;
  if (f.regime && f.regime !== r.regime) reasons.push(`Your employer used the ${f.regime} regime and this return uses the ${r.regime} regime.${f.regime === 'old' && !calc.oldAllowed ? ' A late return cannot use the old one. If you already filed on time, choose “Correcting a filed return” on the first step.' : ' You can change it below.'}`);
  if (f.tax != null && num(e.tds) - f.tax > 10) reasons.push(`Your employer deducted ${inr(num(e.tds) - f.tax)} more than the tax it worked out.`);
  if (f.tax != null && f.tax - num(e.tds) > 10) reasons.push(`Your employer deducted ${inr(f.tax - num(e.tds))} less than the tax it worked out.`);
  if (f.taxable != null && Math.abs(r.totalIncome - f.taxable) > 10) reasons.push(`Taxable income here is ${inr(Math.abs(r.totalIncome - f.taxable))} ${r.totalIncome > f.taxable ? 'higher' : 'lower'} than on your Form 16.`);
  if (r.paid.total - num(e.tds) > 0) reasons.push(`This return also counts ${inr(r.paid.total - num(e.tds))} of tax paid outside this job.`);
  if (r.relief.total) reasons.push(`It includes ${inr(r.relief.total)} of foreign tax credit.`);
  if (r.lateFee) reasons.push(`It includes a late filing fee of ${inr(r.lateFee)}.`);
  return { problems, reasons, rows: [['Regime', f.regime ? f.regime[0].toUpperCase() + f.regime.slice(1) : 'Not found', r.regime === 'new' ? 'New' : 'Old'], ['Taxable income', f.taxable ?? 'Not found', r.totalIncome], ['Tax for the year', f.tax ?? 'Not found', ours], ['Tax deducted by this employer', num(e.tds), num(e.tds)]] };
}

export function runChecks(state, calc, rules, today) {
  const out = [], p = state.profile, r = calc.result, o = state.other || {};
  const add = (level, title, text, step) => out.push({ level, title, text, step });
  for (const b of calc.form.blocks) add('fix', 'This return needs a chartered accountant', b, 'you');

  // Anything here means the refund itself cannot be trusted yet.
  for (const x of compareWithForm16(state, calc, rules)?.problems || []) out.push({ level: 'fix', doubt: true, ...x });
  for (const e of state.employers || []) if (e.f16?.relief) add('look', 'Relief under section 89 is not included', `Your Form 16 shows ${inr(e.f16.relief)} of relief for salary arrears. File Form 10E on the portal and claim it there.`, 'taxes');

  // Deadlines
  if (p.filing === 'late') {
    if (today > rules.belatedLastDate) add('fix', 'The last date for a late return has passed', 'After 31 December 2026 a first return for this year can only be filed as an updated return (ITR-U), which this tool does not cover.', 'you');
    else add('look', 'File by 31 December 2026', 'That is the last date for a late return. Only the new regime is available, and this year’s capital losses cannot be carried forward.', 'you');
  }
  if (p.filing === 'revised') {
    if (r.net < 0) add('look', 'Did you already get a refund?', `${inr(-r.net)} is the refund for the whole year. If part of it was paid after your first return, you only get the difference now. If you paid tax with that return, enter it on the Tax step.`, 'taxes');
    if (today > rules.revisedLastDate) add('fix', 'The last date to revise has passed', 'Returns for this year could be revised until 31 March 2027.', 'you');
    else if (today > rules.belatedLastDate) add('look', 'A fee applies to revising now', `Revised returns filed after 31 December 2026 carry a fee of ${inr(r.totalIncome <= rules.lateFee.incomeUpTo ? rules.lateFee.low : rules.lateFee.high)} (section 234-I). It is not in the total here.`, 'you');
  }
  if (p.filing === 'ontime' && today > rules.dueDate) add('fix', 'The due date was 31 July 2026', 'If you have not filed yet, choose “filing late”. If you filed on time and are correcting it, choose “revising”.', 'you');

  // Comparison with the AIS
  const pairs = compareWithAis(state, r);
  for (const x of pairs.filter((q) => !q.ok)) {
    const less = x.mine < x.ais, step = ['sales', 'crypto'].includes(x.key) ? 'investments' : 'income';
    add(less ? 'fix' : 'look', `${x.label}: ${inr(Math.abs(x.ais - x.mine))} ${less ? 'less' : 'more'} than your AIS`,
      `You have ${inr(x.mine)} and the AIS shows ${inr(x.ais)}. ${less ? 'Add what is missing, or send feedback on the AIS if it is wrong.' : 'This is fine if the AIS is incomplete. Keep the statement that supports your figure.'}`, step);
  }
  if (!state.ais) add('look', 'No AIS added', 'The tax department compares your return with your Annual Information Statement. Add it on the Documents step to catch differences first.', 'documents');
  if (state.ais?.totals?.cash && !p.tds194n) add('fix', 'Tax was deducted on cash withdrawals', 'Your AIS shows section 194N. Tick it on the first step, because it changes the form you need.', 'you');
  if (state.ais?.totals?.remittance && !p.foreignAssets && !(state.foreign?.holdings || []).length) add('look', 'You sent money abroad', 'Your AIS shows foreign remittances. If any of it is invested or held abroad, Schedule FA is compulsory.', 'investments');

  // Trades
  const bad = calc.cg.rows.filter((x) => x.problems.length);
  for (const [text, n] of Object.entries(bad.flatMap((x) => x.problems).reduce((a, t) => ({ ...a, [t]: (a[t] || 0) + 1 }), {}))) {
    if (text === 'Exchange rate is missing') continue;
    add('fix', `${n} ${n === 1 ? 'sale needs' : 'sales need'} attention`, text + '.', 'investments');
  }
  const missing = ratesNeeded(state, rules).filter((x) => !num(state.rates?.[x.key]));
  if (missing.length) add('fix', `${missing.length} exchange ${missing.length === 1 ? 'rate is' : 'rates are'} missing`, 'Sales without a rate are left out of the tax above.', 'investments');

  // Foreign assets
  const foreignTrades = (state.trades || []).some((t) => t.type === 'foreign');
  const holdings = state.foreign?.holdings || [];
  if (p.residency === 'ROR' && (p.foreignAssets || foreignTrades) && !holdings.length) add('fix', 'Schedule FA is empty', 'You must list every foreign share or account held at any time in calendar year 2025, even if you sold it or made nothing. Leaving it out can bring a large penalty under the Black Money Act.', 'investments');
  const unlisted = p.residency === 'ROR' && holdings.length ? holdingsFromTrades(state, rules).length : 0;
  if (unlisted) add('fix', `${unlisted} foreign ${unlisted === 1 ? 'lot is' : 'lots are'} missing from Schedule FA`, 'You sold these after 1 January 2025, so you held them during the calendar year and they must be listed too. One button adds them.', 'investments');
  if (r.relief.total > 0) add('look', 'File Form 67 for your foreign tax credit', 'Submit it on the portal before the return. The credit here is an estimate: the lower of the foreign tax and the average Indian tax on that income.', 'taxes');
  if (num(o.foreignDividends) && !num(o.foreignTax)) add('look', 'Foreign dividends without foreign tax', 'US companies usually withhold 25% from dividends paid to residents of India. Enter it to claim credit.', 'income');

  // Tax and form
  if (num(state.deductions?.npsEmployer) && !num(state.deductions?.basicSalary) && !num(state.deductions?.npsOnForm16)) add('fix', 'Basic salary is missing', 'The deduction for your employer’s NPS contribution is a percentage of basic salary, so nothing is deducted until you enter it.', 'deductions');
  const special = r.tax.specialTotal;
  if (r.regime === 'new' && r.tax.rebate > 0 && r.totalIncome > rules.rebate.new.limit && special > 0) add('look', 'The rebate depends on how the ₹12 lakh limit is read', `Your total income is above ₹12 lakh, but only because of capital gains. The official utility tests the limit without those gains, so ${inr(r.tax.rebate)} of rebate is included here. The department’s help page words it as total income. Check the figure the portal shows before you submit.`, 'filing');
  if (r.net >= 10000) add('look', 'Interest may be added', `You have ${inr(r.net)} to pay. When it is ₹10,000 or more, the portal usually adds interest for late or short advance tax (sections 234A, 234B and 234C). It is not included here.`, 'taxes');
  const f16 = (state.files || []).find((f) => f.regime);
  if (f16 && f16.regime !== r.regime) add('note', `Your employer used the ${f16.regime} regime`, `You can still file under the ${r.regime} regime. Your refund or tax due will reflect the difference.`, 'taxes');
  if ((state.employers || []).length > 1) add('look', 'You had more than one employer', 'Each may have given you the full standard deduction and basic exemption, so extra tax is common. Only one deduction is allowed, and that is what is used here.', 'income');
  const divSplit = sum(o.dividendPeriods || [], num), div = num(o.dividends) + (p.residency === 'ROR' ? num(o.foreignDividends) : 0);
  if (div && Math.abs(divSplit - div) > 5) add('look', 'Split your dividends by date', `The portal asks for dividends in five periods. Yours add up to ${inr(divSplit)} of ${inr(div)}.`, 'income');
  if (r.totalIncome > rules.scheduleALAbove) add('look', 'Schedule AL is compulsory', 'Total income is above ₹1 crore, so the portal also asks for your assets and liabilities on 31 March 2026.', 'filing');
  if (r.regime === 'old' && r.house.rows.some((h) => h.use === 'self' && h.interest)) add('note', 'Keep your home loan certificate', 'The portal asks for the lender, account number, sanction date and balance.', 'income');
  if (r.carryForward.lost > 0) add('note', 'Some losses are lost', `${inr(r.carryForward.lost)} of capital loss cannot be carried forward because the return is late.`, 'investments');
  if (!num(o.savings) && !num(o.deposits)) add('note', 'No bank interest entered', 'Interest is taxable even when it is small. Add up the interest from every account.', 'income');
  if (pos(r.paid.other + r.paid.salary) > 0) add('note', 'Match tax deducted with Form 26AS', 'The portal only gives credit for tax that appears in your Form 26AS.', 'taxes');
  const rank = { fix: 0, look: 1, note: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
