// Finds the realised-trades table in a broker's tax report by its column names,
// so it does not depend on one broker's exact layout.
import { parseCsv, readXlsx, toDate, looksNumeric, num } from './tables.js';

const COLUMNS = {
  name: ['symbol', 'stock name', 'scheme name', 'scrip name', 'security name', 'script name', 'name', 'instrument', 'security', 'fund name', 'scrip', 'description', 'company name', 'stock'],
  isin: ['isin', 'isin code', 'isin no'],
  qty: ['quantity', 'qty', 'matched quantity', 'units', 'no of shares', 'sold quantity', 'sell quantity', 'quantity sold', 'shares'],
  bought: ['entry date', 'buy date', 'purchase date', 'date acquired', 'acquisition date', 'date of purchase', 'opened date', 'bought date', 'buy trade date', 'acquired date', 'vest date'],
  sold: ['exit date', 'sell date', 'sale date', 'date sold', 'redeem date', 'redemption date', 'date of sale', 'closed date', 'sold date', 'sell trade date'],
  cost: ['adjusted cost basis', 'buy value', 'purchase value', 'buy amount', 'cost basis', 'cost basis cb', 'purchase amount', 'purchase cost', 'cost of acquisition', 'acquisition cost', 'total cost', 'invested value', 'purchase consideration'],
  sale: ['sell value', 'sale value', 'sell amount', 'total proceeds', 'proceeds', 'redeem value', 'redemption amount', 'sale amount', 'sale consideration', 'full value of consideration', 'redemption value', 'sales proceeds'],
  buyPrice: ['buy price', 'purchase price', 'purchase nav', 'entry price', 'buy rate', 'cost per share', 'acquisition cost per share', 'buy avg'],
  sellPrice: ['sell price', 'redeem price', 'sale price', 'exit price', 'sell rate', 'redemption nav', 'redemption price', 'proceeds per share', 'sale nav', 'sell avg'],
  fmv: ['fair market value', 'fmv', 'grandfathered nav', 'fmv as on 31 01 2018', 'fmv on 31 jan 2018', 'nav as on 31 01 2018', 'fmv per unit', 'fair market value per share'],
  category: ['category', 'asset class', 'type', 'scheme type', 'asset type', 'instrument type', 'segment'],
  currency: ['currency'],
};
const CHARGES = ['brokerage', 'exchange transaction charges', 'ipft', 'sebi charges', 'cgst', 'sgst', 'igst', 'gst', 'stamp duty', 'commission', 'charges', 'other charges', 'expenses', 'transfer expenses', 'commissions fees'];
const clean = (v) => String(v ?? '').toLowerCase().replace(/\((₹|rs|inr|usd|\$)\)|[₹$]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

function headerMap(row) {
  const cells = row.map(clean), map = {};
  for (const [key, names] of Object.entries(COLUMNS)) {
    // Earlier names win: "adjusted cost basis" is preferred to "acquisition cost".
    for (const n of names) { const i = cells.indexOf(n); if (i >= 0) { map[key] = i; break; } }
  }
  const has = (a, b) => map[a] != null || (map[b] != null && map.qty != null);
  if (map.bought == null || map.sold == null || !has('cost', 'buyPrice') || !has('sale', 'sellPrice')) return null;
  map.charges = cells.flatMap((c, i) => (CHARGES.includes(c) ? [i] : []));
  return map;
}

const monthFirstIn = (values, fallback) => {
  let first = false, second = false;
  for (const v of values) {
    const m = String(v).match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (m) { if (m[1] > 12) first = true; if (m[2] > 12) second = true; }
  }
  return first === second ? fallback : second;
};

function classify(r, context) {
  const text = `${context} ${r.category}`.toLowerCase(), isin = r.isin.toUpperCase();
  if (/crypto|virtual digital/.test(text)) return 'crypto';
  if (r.foreign) return 'foreign';
  if (/\bunlisted\b/.test(text)) return 'unlisted';
  if (/^IN[0-9]/.test(isin) || /bond|debenture|\bncd\b/.test(text)) return 'bond';
  const fund = /^INF/.test(isin) || /mutual fund|scheme/.test(text);
  if (/debt|liquid|overnight|gilt|money market/.test(text)) return 'debtmf';
  if (/non[ -]?equity|gold|silver|international|overseas|fund of fund/.test(text)) return fund && !/etf|exchange traded/i.test(r.name + text) && !/non[ -]?equity/.test(context.toLowerCase()) ? 'fund' : 'etf';
  return 'equity';
}

function readRows(rows, sheetName, fileName, out) {
  let map = null, section = '', monthFirst = false, foreign = false;
  const headText = rows.slice(0, 40).flat().join(' ');
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    const filled = row.filter((c) => c !== '');
    if (!filled.length) continue;
    const m = headerMap(row);
    if (m) {
      map = m; out.tables++;
      const body = rows.slice(i + 1).map((r) => r || []);
      const isins = m.isin != null ? body.map((r) => String(r[m.isin] || '')).filter((x) => /^[A-Z]{2}[A-Z0-9]{9}\d$/i.test(x)) : [];
      foreign = isins.length ? !/^IN/i.test(isins[0])
        : /\$|\busd\b/i.test(headText + ' ' + body.slice(0, 5).flat().join(' ')) || /adjusted cost basis|date acquired|date sold|closed date/i.test(row.join(' '));
      monthFirst = monthFirstIn(body.flatMap((r) => [r[m.bought], r[m.sold]]), foreign);
      continue;
    }
    if (filled.length <= 2 && !looksNumeric(filled[0]) && String(filled[0]).length < 80) { section = String(filled[0]); continue; }
    if (!map) continue;
    const get = (k) => (map[k] == null ? '' : row[map[k]] ?? '');
    const bought = toDate(get('bought'), monthFirst), sold = toDate(get('sold'), monthFirst);
    if (!bought && !sold) continue; // totals and notes
    const context = `${sheetName} ${section}`;
    const qty = num(get('qty'));
    const cur = String(get('currency')).toUpperCase().trim();
    const isForeign = cur ? cur !== 'INR' : foreign;
    const r = {
      name: String(get('name')), isin: String(get('isin')), category: String(get('category')), foreign: isForeign, qty, bought, sold,
      cost: map.cost != null ? num(get('cost')) : qty * num(get('buyPrice')),
      sale: map.sale != null ? num(get('sale')) : qty * num(get('sellPrice')),
      expenses: map.charges.reduce((t, c) => t + num(row[c]), 0), fmv2018: num(get('fmv')),
    };
    if (/f&o|f & o|futures|options|commodity|currency deriv/i.test(context) || /intraday|speculat/i.test(section)) {
      if (/intraday|speculat/i.test(section)) out.intraday++; else out.fno++;
      continue;
    }
    if (!bought || !sold) { out.skipped++; continue; }
    const type = classify(r, context);
    // Schedule 112A needs the 2018 price per share; ask again if the file's figure looks like a total.
    const fmv = r.fmv2018 && qty && r.fmv2018 > 20 * (r.sale / qty) ? r.fmv2018 / qty : r.fmv2018;
    out.trades.push({
      type, name: r.name, isin: r.isin, qty, bought, sold, cost: round2(r.cost), sale: round2(r.sale), expenses: round2(r.expenses),
      fmv2018: fmv ? round2(fmv) : '', currency: isForeign ? cur || 'USD' : 'INR', buyRate: '', sellRate: '', from: fileName,
    });
  }
}
const round2 = (v) => Math.round(v * 100) / 100;

export function readBrokerRows(sheets, fileName) {
  const out = { trades: [], tables: 0, skipped: 0, intraday: 0, fno: 0 };
  for (const s of sheets) readRows(s.rows, s.name, fileName, out);
  return out;
}
export async function readBrokerFile(name, buffer) {
  const sheets = /\.xlsx$/i.test(name) ? await readXlsx(buffer) : [{ name: '', rows: parseCsv(new TextDecoder().decode(buffer)) }];
  return readBrokerRows(sheets, name);
}
