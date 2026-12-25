import { round, pos } from './util.js';

export function slabTax(income, slabs) {
  let tax = 0, from = 0;
  for (const [to, rate] of slabs) {
    if (income > from) tax += (Math.min(income, to) - from) * rate;
    from = to;
  }
  return round(tax);
}

export const slabsFor = (rules, regime, age) => (regime === 'new' ? rules.slabs.new : rules.slabs.old[age] || rules.slabs.old.below60);

// Tax on a given amount when the lowest-taxed income is counted first. The
// utility uses this to work out the tax at exactly ₹50 lakh and ₹1 crore.
// Each tranche is [amount, rate, tax on all of it].
function taxOnFirst(limit, tranches) {
  let left = limit, tax = 0;
  for (const [amount, rate, whole] of [...tranches].sort((a, b) => a[1] - b[1])) {
    if (amount < left) { tax += whole; left -= amount; } else { tax += left * rate; break; }
  }
  return Math.trunc(tax);
}

/**
 * Tax on a total income. `special` holds the gains taxed at fixed rates and is
 * already inside totalIncome: { st20, lt112, lt112A, vda, lottery }.
 */
export function taxOnIncome({ rules, regime, age = 'below60', resident = true, totalIncome, special = {} }) {
  const g = rules.gains;
  const s = { st20: 0, lt112: 0, lt112A: 0, vda: 0, ...special };
  const slabs = slabsFor(rules, regime, resident ? age : 'below60');
  const specialTotal = s.st20 + s.lt112 + s.lt112A + s.vda;
  const normal = pos(totalIncome - specialTotal);
  const normalTax = slabTax(normal, slabs);

  // A resident's unused basic exemption reduces these gains, in the utility's order.
  let spare = resident ? pos(slabs[0][0] - normal) : 0;
  const taxable = {}, exempted = {};
  for (const k of ['st20', 'lt112', 'lt112A']) {
    exempted[k] = Math.min(spare, s[k]);
    taxable[k] = s[k] - exempted[k];
    spare -= exempted[k];
  }
  const exempt112A = Math.min(taxable.lt112A, g.ltcg112AExempt);
  const parts = {
    st20: round(taxable.st20 * g.stcg111A),
    lt112: round(taxable.lt112 * g.ltcg),
    lt112A: round((taxable.lt112A - exempt112A) * g.ltcg),
    vda: round(s.vda * g.vda),
  };
  const specialTax = parts.st20 + parts.lt112 + parts.lt112A + parts.vda;
  const before = normalTax + specialTax;

  const r = rules.rebate[regime];
  let rebate = 0;
  if (resident) {
    if (regime === 'new') {
      // The utility tests the ₹12 lakh limit on income without the special-rate gains,
      // and never lets the rebate reduce the tax on those gains.
      rebate = normal <= r.limit ? Math.min(normalTax, r.max) : pos(normalTax - (normal - r.limit));
    } else if (totalIncome <= r.limit) {
      rebate = Math.min(before - parts.lt112A, r.max);
    }
  }
  const afterRebate = pos(before - rebate);

  // Surcharge, with marginal relief so that crossing a limit never costs more
  // than the income above that limit.
  const tranches = [];
  const put = (amount, rate, whole = amount * rate) => amount > 0 && tranches.push([amount, rate, whole]);
  let from = 0;
  for (const [to, rate] of slabs) {
    put(Math.min(normal, to) - from, rate);
    from = to;
  }
  put(exempted.st20 + exempted.lt112 + exempted.lt112A, 0);
  put(taxable.st20, g.stcg111A, parts.st20);
  put(taxable.lt112 + taxable.lt112A, g.ltcg, parts.lt112 + parts.lt112A);
  put(s.vda, g.vda, parts.vda);
  const income = Math.floor(totalIncome / 10) * 10;
  let surcharge = 0, surchargeRate = 0, relief = 0;
  rules.surcharge.forEach(([limit, rate], i) => {
    if (income <= limit) return;
    const lowerRate = i ? rules.surcharge[i - 1][1] : 0;
    const atLimit = taxOnFirst(limit, tranches) * (1 + lowerRate);
    const full = round(afterRebate * rate);
    relief = pos(afterRebate + full - atLimit - (income - limit));
    surcharge = pos(round(full - relief));
    surchargeRate = rate;
  });
  const cess = round((afterRebate + surcharge) * rules.cess);
  return {
    totalIncome, normal, specialTotal, normalTax, taxable, exempted, exempt112A, parts, specialTax, before, rebate, afterRebate,
    surcharge, surchargeRate, relief: round(relief), cess, total: afterRebate + surcharge + cess,
  };
}
