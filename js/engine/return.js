import { num, round, round10, pos, sum } from './util.js';
import { analyseTrades, byPeriod } from './capital-gains.js';
import { taxOnIncome } from './tax.js';

const NORMAL = ['salary', 'house', 'other'];
const permutations = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));

// Takes `amount` out of the named pots, in order. Returns what is left over.
function setOff(amount, pots, order, log, label) {
  for (const k of order) {
    const used = Math.min(amount, pos(pots[k]));
    if (used > 0) { pots[k] -= used; amount -= used; log.push({ loss: label, against: k, amount: used }); }
  }
  return amount;
}

export function salaryIncome(employers, regime, rules) {
  const jobs = employers.map((e) => {
    const gross = num(e.salary) + num(e.perquisites) + num(e.profits);
    const exempt = num(e.exemptAlways) + (regime === 'old' ? num(e.exemptOld) : 0);
    return { name: e.name, gross, exempt: Math.min(gross, exempt), net: pos(gross - exempt) };
  });
  const gross = round(sum(jobs, (j) => j.gross)), exempt = round(sum(jobs, (j) => j.exempt)), net = gross - exempt;
  const standard = Math.min(net, rules.standardDeduction[regime]);
  const profTax = regime === 'old' ? Math.min(net - standard, rules.professionalTaxMax, round(sum(employers, (e) => num(e.profTax)))) : 0;
  return { jobs, gross, exempt, net, standard, profTax, income: net - standard - profTax };
}

export function houseIncome(houses, regime, rules) {
  let selfInterestLeft = rules.house.selfInterestMax;
  const rows = houses.map((h) => {
    const share = h.share === '' || h.share == null ? 1 : num(h.share) / 100;
    if (h.use === 'let') {
      const annual = round(pos(num(h.rent) - num(h.municipalTax)) * share);
      const standard = round(annual * rules.house.standardRate);
      const interest = round(num(h.interest));
      return { ...h, annual, standard, interest, income: annual - standard - interest };
    }
    // Interest on a home you live in counts only in the old regime, up to ₹2 lakh in all.
    const interest = regime === 'old' ? Math.min(round(num(h.interest)), selfInterestLeft) : 0;
    selfInterestLeft -= interest;
    return { ...h, annual: 0, standard: 0, interest, income: -interest };
  });
  return { rows, total: sum(rows, (r) => r.income) };
}

function deductionsFor(state, regime, rules, salary, normalIncome) {
  const d = state.deductions || {}, c = rules.deductions, p = state.profile;
  const senior = p.age !== 'below60', base = num(d.basicSalary);
  const lines = [];
  const add = (section, label, claimed, limit) => {
    claimed = round(num(claimed));
    if (claimed > 0) lines.push({ section, label, claimed, allowed: Math.min(claimed, round(limit)) });
  };
  if (regime === 'old') {
    add('80C', 'Investments: EPF, PPF, ELSS, life insurance, home loan principal, NPS', d.c80, c.c80);
    add('80CCD(1B)', 'Extra NPS contribution', d.nps1b, c.nps1b);
    add('80D', 'Health insurance: self and family', d.healthSelf, senior ? c.d80Senior : c.d80);
    add('80D', 'Health insurance: parents', d.healthParents, d.parentsSenior ? c.d80Senior : c.d80);
    add('80E', 'Education loan interest', d.educationLoan, Infinity);
    add('80G', 'Donations (eligible amount)', d.donations, Infinity);
    const o = state.other || {};
    if (senior) add('80TTB', 'Interest for senior citizens', num(o.savings) + num(o.deposits), c.ttb);
    else add('80TTA', 'Savings account interest', o.savings, c.tta);
    add('Other', 'Other old-regime deductions', d.otherOld, Infinity);
  }
  const rate = regime === 'new' ? c.employerNps.new : p.govtEmployee ? c.employerNps.oldGovt : c.employerNps.old;
  // Without the basic salary, accept the amount an employer already certified on Form 16.
  add('80CCD(2)', 'NPS paid by your employer', d.npsEmployer, base ? base * rate : num(d.npsOnForm16));
  const claimed = sum(lines, (l) => l.allowed);
  // Deductions can only be used against income taxed at slab rates.
  return { lines, claimed, allowed: Math.min(claimed, pos(normalIncome)) };
}

function computeRegime(state, regime, rules, cg) {
  const p = state.profile, late = p.filing === 'late';
  const resident = p.residency !== 'NR';
  const salary = salaryIncome(state.employers || [], regime, rules);
  const house = houseIncome(state.houses || [], regime, rules);
  const o = state.other || {}, bf = state.losses || {};
  const abroad = p.residency === 'ROR' ? { dividends: round(num(o.foreignDividends)), interest: round(num(o.foreignInterest)) } : { dividends: 0, interest: 0 };
  const other = {
    savings: round(num(o.savings)), deposits: round(num(o.deposits)), refundInterest: round(num(o.refundInterest)),
    dividends: round(num(o.dividends)), foreignDividends: abroad.dividends, foreignInterest: abroad.interest, misc: round(num(o.misc)),
  };
  other.total = sum(Object.values(other));

  // Current-year capital losses, in the fixed order of Schedule CG table E:
  // a short-term loss goes to short-term gains first, then long-term; a long-term
  // loss goes to long-term gains only. What is left of the 12.5% gains counts
  // as listed-equity gain first, so the ₹1.25 lakh exemption is not wasted.
  const log = [];
  const pots = { salary: salary.income, house: pos(house.total), other: other.total };
  for (const k of ['stSlab', 'st20', 'lt112', 'lt112A']) pots[k] = pos(cg.net[k]);
  let cyLT = setOff(pos(-cg.net.lt112A) + pos(-cg.net.lt112), pots, ['lt112', 'lt112A'], log, 'This year’s long-term loss');
  let cyST = setOff(pos(-cg.net.st20) + pos(-cg.net.stSlab), pots, ['stSlab', 'st20', 'lt112', 'lt112A'], log, 'This year’s short-term loss');

  // House property loss: usable against other income only in the old regime, up to ₹2 lakh.
  const houseLoss = pos(-house.total);
  let houseUnused = 0, houseLapsed = 0;
  if (houseLoss && regime === 'old') {
    const usable = Math.min(houseLoss, rules.house.lossSetOffMax);
    houseUnused = houseLoss - usable + setOff(usable, pots, ['salary', 'other', 'stSlab', 'st20', 'lt112', 'lt112A'], log, 'House property loss');
  } else houseLapsed = houseLoss;

  const bfHouse = regime === 'old' ? round(num(bf.house)) : 0;
  const bfHouseLeft = setOff(bfHouse, pots, ['house'], log, 'Earlier house property loss');

  // Brought-forward capital losses: Schedule BFLA can be edited, so keep the order with the lowest tax.
  const bfST = round(num(bf.shortTerm)), bfLT = round(num(bf.longTerm));
  const orders = bfST ? permutations(['stSlab', 'st20', 'lt']) : [['stSlab', 'st20', 'lt']];
  let best = null;
  for (const order of orders) {
    const q = { ...pots }, l = [...log];
    const leftLT = setOff(bfLT, q, ['lt112', 'lt112A'], l, 'Earlier long-term loss');
    const leftST = setOff(bfST, q, order.flatMap((k) => (k === 'lt' ? ['lt112', 'lt112A'] : [k])), l, 'Earlier short-term loss');
    const vda = pos(cg.net.vda);
    const normalIncome = sum(NORMAL, (k) => q[k]) + q.stSlab;
    const gross = normalIncome + q.st20 + q.lt112 + q.lt112A + vda;
    const deductions = deductionsFor(state, regime, rules, salary, normalIncome);
    const totalIncome = round10(gross - deductions.allowed);
    const tax = taxOnIncome({ rules, regime, age: p.age, resident, totalIncome, special: { st20: q.st20, lt112: q.lt112, lt112A: q.lt112A, vda } });
    const x = { pots: q, vda, normalIncome, gross, deductions, totalIncome, tax, log: l, leftLT, leftST };
    if (!best || x.tax.total < best.tax.total) best = x;
  }

  const relief = foreignTaxCredit(state, best, abroad, cg);
  const afterRelief = pos(best.tax.total - relief.total);
  // No late fee when income before deductions is within the basic exemption and nothing else makes filing compulsory.
  const mustFile = best.gross > basicLimit(rules, regime, p.age) || p.foreignAssets || (state.foreign?.holdings || []).length > 0;
  const lateFee = late && mustFile ? (best.totalIncome <= rules.lateFee.incomeUpTo ? rules.lateFee.low : rules.lateFee.high) : 0;
  const paid = taxesPaid(state);
  const net = round10(afterRelief + lateFee - paid.total);
  return {
    regime, salary, house, other, ...best, houseLapsed, relief, afterRelief, lateFee, paid, net,
    carryForward: {
      // A return filed after the due date cannot carry forward this year's capital losses.
      shortTerm: best.leftST + (late ? 0 : cyST), longTerm: best.leftLT + (late ? 0 : cyLT),
      house: houseUnused + bfHouseLeft, lost: late ? cyST + cyLT : 0,
    },
    periods: byPeriod(cg.used, { st20: best.pots.st20, stSlab: best.pots.stSlab, lt112A: best.pots.lt112A, lt112: best.pots.lt112, vda: best.vda }, rules),
  };
}

const basicLimit = (rules, regime, age) => (regime === 'new' ? rules.slabs.new : rules.slabs.old[age] || rules.slabs.old.below60)[0][0];

export function taxesPaid(state) {
  const t = state.taxes || {};
  const salary = round(sum(state.employers || [], (e) => num(e.tds)));
  const out = { salary, other: round(num(t.tdsOther)), tcs: round(num(t.tcs)), advance: round(num(t.advance)), self: round(num(t.selfAssessment)) };
  out.total = sum(Object.values(out));
  return out;
}

// Credit for tax paid abroad: the lower of that tax and the Indian tax on the
// same income, at the average rate. An estimate; Form 67 and Schedule TR decide it.
function foreignTaxCredit(state, best, abroad, cg) {
  const t = state.other || {};
  if (state.profile.residency !== 'ROR' || !best.gross) return { total: 0, lines: [], income: 0 };
  const rate = best.tax.total / best.totalIncome || 0;
  const line = (head, income, paid) => {
    const indian = round(pos(income) * rate);
    return { head, income: round(income), paid: round(num(paid)), indian, relief: Math.min(round(num(paid)), indian) };
  };
  const gains = sum(cg.used.filter((r) => r.trade.type === 'foreign'), (r) => r.gain);
  const lines = [line('Other sources (dividends, interest)', abroad.dividends + abroad.interest, t.foreignTax), line('Capital gains', gains, t.foreignTaxGains)]
    .filter((l) => l.paid > 0 || l.income !== 0);
  return { total: Math.min(best.tax.total, sum(lines, (l) => l.relief)), lines, rate };
}

export function chooseForm(state, rules, cg, result) {
  const p = state.profile, why = [], blocks = [];
  if (p.residency === 'NR') blocks.push('Non-resident returns are not supported yet.');
  if (p.fno) blocks.push('F&O or intraday trading is business income, which needs ITR-3.');
  if (p.business) blocks.push('Freelance or business income needs ITR-3 or ITR-4.');
  if (p.propertySale) blocks.push('Sale of land or a building is not supported yet.');
  if (cg.rows.some((r) => r.sameDay)) blocks.push('Your trades include shares bought and sold the same day. That is intraday trading, which needs ITR-3.');
  const income = result.totalIncome, eq = result.pots.lt112A;
  if (income > rules.highestSupportedIncome) blocks.push('Total income above ₹2 crore is not supported yet, because higher surcharge rates apply.');

  if (p.residency === 'RNOR') why.push('you are “not ordinarily resident”');
  if (income - Math.min(eq, rules.gains.ltcg112AExempt) > rules.itr1.incomeMax) why.push('total income is above ₹50 lakh');
  const sold = (b) => cg.used.some((r) => r.bucket === b);
  if (sold('st20') || sold('stSlab')) why.push('you have short-term capital gains or losses');
  if (sold('lt112')) why.push('you have long-term gains on assets other than listed equity');
  if (cg.net.lt112A > rules.gains.ltcg112AExempt) why.push('long-term gains on listed equity are above ₹1.25 lakh');
  if (sold('vda')) why.push('you sold crypto');
  if (cg.net.lt112A < 0) why.push('you have a capital loss');
  const f = state.foreign || {}, o = state.other || {};
  if (p.foreignAssets || (f.holdings || []).length || (f.accounts || []).length || num(o.foreignDividends) || num(o.foreignInterest) || cg.used.some((r) => r.trade.type === 'foreign')) why.push('you have foreign assets or income');
  if (p.unlisted || cg.used.some((r) => r.trade.type === 'unlisted')) why.push('you held unlisted shares');
  if (p.director) why.push('you were a company director');
  if (p.tds194n) why.push('tax was deducted on cash withdrawals (section 194N)');
  if (p.esopDeferral) why.push('tax on your start-up ESOPs is deferred');
  const bf = state.losses || {};
  if (num(bf.shortTerm) || num(bf.longTerm) || num(bf.house)) why.push('you are bringing forward losses');
  if (result.carryForward.house > 0) why.push('you are carrying forward a house property loss');
  if ((state.houses || []).length > rules.itr1.houses) why.push('you own more than two houses');
  return { form: blocks.length ? null : why.length ? 'ITR-2' : 'ITR-1', why, blocks };
}

export function computeReturn(state, rules) {
  const cg = analyseTrades(state.trades || [], rules);
  const regimes = { new: computeRegime(state, 'new', rules, cg), old: computeRegime(state, 'old', rules, cg) };
  const oldAllowed = state.profile.filing !== 'late' && !(state.profile.filing === 'revised' && state.profile.originalRegime === 'new');
  const cheaper = regimes.old.net < regimes.new.net ? 'old' : 'new';
  const recommended = oldAllowed ? cheaper : 'new';
  const chosen = oldAllowed && ['old', 'new'].includes(state.profile.regime) ? state.profile.regime : recommended;
  const result = regimes[chosen];
  return { cg, regimes, oldAllowed, cheaper, recommended, chosen, result, form: chooseForm(state, rules, cg, result), saving: Math.abs(regimes.old.net - regimes.new.net) };
}
