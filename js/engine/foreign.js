// Exchange rates are kept once per currency and date, then used everywhere:
// state.rates = { 'USD|2025-07-31': 86.2 }
import { num, round } from './util.js';

const key = (cur, date) => `${cur}|${date}`;
// Rule 115: gains are converted at the rate on the last day of the month before the sale.
export function endOfPreviousMonth(iso) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
}
const isForeign = (t) => t.currency && t.currency !== 'INR';

export function withRates(state) {
  const rate = (cur, date) => num(state.rates?.[key(cur, date)]);
  return { ...state, trades: (state.trades || []).map((t) => (isForeign(t) && t.bought && t.sold
    ? { ...t, buyRate: rate(t.currency, t.bought), sellRate: rate(t.currency, endOfPreviousMonth(t.sold)) } : t)) };
}

export function holdingValues(h, state, rules) {
  const cur = h.currency || 'USD', end = rules.calendarYear.end;
  const rate = (date) => num(state.rates?.[key(cur, date)]);
  return {
    initial: round(num(h.qty) * num(h.buyPrice) * rate(h.acquired)),
    peak: round(num(h.qty) * num(h.peakPrice) * rate(h.peakDate)),
    closing: round(num(h.qtyEnd) * num(h.endPrice) * rate(end)),
    income: round(num(h.dividends)), proceeds: round(num(h.proceeds)),
  };
}

// Every rate the return needs, with the reason, so each is typed only once.
export function ratesNeeded(state, rules) {
  const need = new Map();
  const add = (cur, date, why) => {
    if (!date) return;
    const k = key(cur, date), x = need.get(k) || { key: k, currency: cur, date, why: new Set() };
    x.why.add(why); need.set(k, x);
  };
  for (const t of state.trades || []) if (isForeign(t) && t.bought && t.sold) {
    add(t.currency, t.bought, 'cost of shares'); add(t.currency, endOfPreviousMonth(t.sold), 'sale value');
  }
  for (const h of state.foreign?.holdings || []) {
    const cur = h.currency || 'USD';
    if (num(h.buyPrice)) add(cur, h.acquired, 'opening value for Schedule FA');
    if (num(h.peakPrice)) add(cur, h.peakDate, 'highest value for Schedule FA');
    if (num(h.qtyEnd)) add(cur, rules.calendarYear.end, 'closing value for Schedule FA');
  }
  return [...need.values()].map((x) => ({ ...x, why: [...x.why].join(', ') })).sort((a, b) => (a.key < b.key ? -1 : 1));
}

// Shares sold during the calendar year were still "held at any time" in it, so Schedule FA wants them.
export function holdingsFromTrades(state, rules) {
  const { start, end } = rules.calendarYear;
  const have = new Set((state.foreign?.holdings || []).map((h) => h.fromTrade).filter(Boolean));
  return (state.trades || []).filter((t) => isForeign(t) && t.bought && t.sold && t.bought <= end && t.sold >= start).map((t) => {
    const soldInYear = t.sold <= end, qty = num(t.qty);
    const rate = num(state.rates?.[key(t.currency, endOfPreviousMonth(t.sold))]);
    return {
      fromTrade: [t.name, t.bought, t.sold, t.qty, t.sale].join('|'), currency: t.currency, name: t.name, country: 'United States of America', address: '', zip: '', nature: 'Listed company',
      acquired: t.bought, qty, buyPrice: qty ? Math.round((num(t.cost) / qty) * 1e4) / 1e4 : '', peakPrice: '', peakDate: '', qtyEnd: soldInYear ? 0 : qty, endPrice: '',
      dividends: '', proceeds: soldInYear && rate ? round(num(t.sale) * rate) : '',
    };
  }).filter((h) => !have.has(h.fromTrade));
}
