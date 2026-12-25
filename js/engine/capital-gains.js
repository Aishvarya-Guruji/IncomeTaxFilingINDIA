import { num, round, pos, sum, addMonths } from './util.js';

// months: how long it must be held for MORE than, to be long term.
// longItem / shortItem: the item number in Schedule CG of ITR-2.
export const ASSETS = {
  equity: { label: 'Listed shares or equity mutual fund', months: 12, short: 'st20', long: 'lt112A', shortItem: 'A2', longItem: 'B3' },
  foreign: { label: 'Foreign shares or ETFs (RSU, ESPP)', months: 24, short: 'stSlab', long: 'lt112', shortItem: 'A5', longItem: 'B8' },
  debtmf: { label: 'Debt mutual fund', months: 24, short: 'stSlab', long: 'lt112', shortItem: 'A5', longItem: 'B8' },
  fund: { label: 'Gold, international or other fund', months: 24, short: 'stSlab', long: 'lt112', shortItem: 'A5', longItem: 'B8' },
  etf: { label: 'Listed gold or other non-equity ETF', months: 12, short: 'stSlab', long: 'lt112', shortItem: 'A5', longItem: 'B8' },
  bond: { label: 'Listed bond or debenture', months: 12, short: 'stSlab', long: 'lt112', shortItem: 'A5', longItem: 'B2' },
  unlisted: { label: 'Unlisted Indian shares', months: 24, short: 'stSlab', long: 'lt112', shortItem: 'A5', longItem: 'B8' },
  crypto: { label: 'Crypto or other virtual digital asset', months: 0, short: 'vda', long: 'vda', shortItem: 'VDA', longItem: 'VDA' },
};
export const BUCKETS = {
  st20: 'Short-term, listed equity (20%)',
  stSlab: 'Short-term, other assets (slab rate)',
  lt112A: 'Long-term, listed equity (12.5% above ₹1.25 lakh)',
  lt112: 'Long-term, other assets (12.5%)',
  vda: 'Crypto (30%)',
};

export function analyseTrade(t, rules) {
  const asset = ASSETS[t.type] || ASSETS.equity;
  const problems = [];
  if (!t.bought) problems.push('Purchase date is missing');
  if (!t.sold) problems.push('Sale date is missing');
  if (t.bought && t.sold && t.sold < t.bought) problems.push('Sold before it was bought');
  if (t.sold && (t.sold < rules.start || t.sold > rules.end)) problems.push(`Sold outside FY ${rules.fy}, so it is left out`);

  const foreign = !!t.currency && t.currency !== 'INR';
  const buyRate = foreign ? num(t.buyRate) : 1, sellRate = foreign ? num(t.sellRate) : 1;
  if (foreign && (!buyRate || !sellRate)) problems.push('Exchange rate is missing');

  const sameDay = t.type === 'equity' && t.bought && t.bought === t.sold;
  if (sameDay) problems.push('Bought and sold the same day: this is intraday trading (business income), so it is left out');

  const long = !!(t.bought && t.sold) && t.type !== 'crypto'
    && !(t.type === 'debtmf' && t.bought >= rules.gains.debtFundCutoff)
    && t.sold > addMonths(t.bought, asset.months);
  const bucket = long ? asset.long : asset.short;
  const item = long ? asset.longItem : asset.shortItem;

  const sale = round(num(t.sale) * sellRate);
  const actualCost = num(t.cost) * buyRate;
  // Only the purchase price is deductible for crypto.
  const expenses = bucket === 'vda' ? 0 : num(t.expenses) * sellRate;

  // Shares held on 31 January 2018: cost is the higher of the actual cost and
  // the lower of that day's value and the sale value (Schedule 112A columns 7 to 11).
  const grandfathered = bucket === 'lt112A' && t.bought <= rules.gains.grandfatherDate;
  const fmvTotal = grandfathered ? round(num(t.qty) * num(t.fmv2018)) : 0;
  const lower = grandfathered ? Math.min(sale, fmvTotal) : 0;
  const cost = round(Math.max(actualCost, lower));
  if (grandfathered && !num(t.fmv2018)) problems.push('Price on 31 January 2018 is missing');

  const deductions = round(cost + expenses);
  const usable = !!(t.bought && t.sold) && t.sold >= t.bought && t.sold >= rules.start && t.sold <= rules.end
    && !sameDay && !(foreign && (!buyRate || !sellRate));
  return { trade: t, bucket, item, long, sale, actualCost, cost, expenses, deductions, gain: sale - deductions, grandfathered, fmvTotal, lower, sameDay, usable, problems };
}

export function analyseTrades(trades, rules) {
  const rows = trades.map((t) => analyseTrade(t, rules));
  const used = rows.filter((r) => r.usable);
  const net = Object.fromEntries(Object.keys(BUCKETS).map((b) => {
    const mine = used.filter((r) => r.bucket === b);
    // Crypto losses cannot be set off against anything, not even other crypto gains.
    return [b, sum(mine, (r) => (b === 'vda' ? pos(r.gain) : r.gain))];
  }));
  const items = {};
  for (const r of used) {
    const k = r.item + '|' + r.bucket;
    const x = (items[k] ??= { item: r.item, bucket: r.bucket, sale: 0, cost: 0, expenses: 0, gain: 0, count: 0 });
    x.sale += r.sale; x.cost += r.cost; x.expenses += r.deductions - r.cost; x.gain += r.gain; x.count++;
  }
  return { rows, used, net, items: Object.values(items) };
}

// Splits each kind of gain across the five periods the form asks for. Losses are
// taken out of the earliest periods first, and each row adds up to the final figure.
export function byPeriod(used, final, rules) {
  const periodOf = (d) => rules.periods.findIndex((p) => d <= p.end);
  const out = {};
  for (const [bucket, total] of Object.entries(final)) {
    const p = rules.periods.map(() => 0);
    for (const r of used) if (r.bucket === bucket) p[periodOf(r.trade.sold)] += bucket === 'vda' ? pos(r.gain) : r.gain;
    const gains = p.map(pos);
    let excess = sum(gains) - total;
    for (let i = 0; i < gains.length && excess > 0; i++) {
      const cut = Math.min(gains[i], excess);
      gains[i] -= cut; excess -= cut;
    }
    out[bucket] = gains;
  }
  return out;
}

const csvCell = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
export const CSV_112A_HEADER = [
  'Share/Unit acquired (On or before / after 31st Jan 2018)\n(Col 1a)', 'ISIN Code\n(Col 2)', 'Name of the Share/Unit \n(Col 3)',
  'No. of Shares/Units \n(Col 4)', 'Sale-price per Share/Unit \n(Col 5)',
  'Full Value of Consideration\nIf shares/units are acquired on or before 31st January, 2018 (Total Sale Value) (4*5) or  If  shares/units are acquired after 31st January, 2018 - Please enter Full Value of Consideration\n(Col 6)',
  'Cost of acquisition without indexation (higher of 8 or 9 )\n(Col 7)', 'Cost of acquisition\n(Col 8)',
  'If the long term capital asset was acquired before 01.02.2018, Lower of 6 & 11\n(Col 9)',
  'Fair Market Value per share/unit as on 31st January,2018\n(Col 10)',
  'Total Fair Market Value as on 31st January, 2018 of capital asset as per section 55(2)(ac)- (4*10)\n(Col 11)',
  'Expenditure wholly and exclusively in connection with transfer\n(Col 12)', 'Total deductions (7+12)\n(Col 13)',
  'Balance (6-13)  Item 7(a) of LTCG Schedule of ITR2\n(Col 14)',
];
const r4 = (v) => Math.round(v * 1e4) / 1e4;

// Rows for Schedule 112A, following the department's own filling instructions:
// one consolidated row for everything bought after 31 January 2018, and one row
// per holding for anything bought on or before it.
export function schedule112A(used) {
  const rows = used.filter((r) => r.bucket === 'lt112A');
  const out = [];
  for (const r of rows.filter((x) => x.grandfathered)) {
    const qty = num(r.trade.qty);
    out.push(['BE', r.trade.isin || 'INNOTAVAILAB', (r.trade.name || 'NOT NAMED').replace(/[^A-Za-z0-9 ]/g, ' ').trim(), r4(qty), qty ? r4(r.sale / qty) : 0,
      r.sale, r.cost, r4(r.actualCost), r.lower, r4(num(r.trade.fmv2018)), r.fmvTotal, r4(r.expenses), r.deductions, r.gain]);
  }
  const later = rows.filter((x) => !x.grandfathered);
  if (later.length) {
    const sale = sum(later, (r) => r.sale), cost = sum(later, (r) => r.cost), exp = sum(later, (r) => r.deductions - r.cost);
    out.push(['AE', 'INNOTREQUIRD', 'CONSOLIDATED', '', '', sale, cost, cost, 0, '', 0, exp, cost + exp, sale - cost - exp]);
  }
  return out;
}
export const csv112A = (used) => [CSV_112A_HEADER, ...schedule112A(used)].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
