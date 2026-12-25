import rules from './rules/fy2025-26.js';
import sample from './sample.js';
import { num, inr, round } from './engine/util.js';
import { computeReturn } from './engine/return.js';
import { ASSETS, BUCKETS, csv112A } from './engine/capital-gains.js';
import { withRates, ratesNeeded, holdingsFromTrades, holdingValues, endOfPreviousMonth } from './engine/foreign.js';
import { runChecks, compareWithAis, compareWithForm16 } from './engine/checks.js';
import { filingSheet, sheetAsText } from './engine/filing-sheet.js';
import { readFile } from './readers/index.js';
import { maskedLayout } from './readers/layout.js';
import { applyRead, describeRead } from './apply.js';

const STEPS = [['you', 'You'], ['documents', 'Documents'], ['income', 'Income'], ['investments', 'Investments'], ['deductions', 'Deductions'], ['taxes', 'Tax'], ['checks', 'Checks'], ['filing', 'Filing sheet']];
export const blank = () => ({
  v: 1, sample: false,
  profile: { age: 'below60', residency: 'ROR', filing: today() > rules.dueDate ? 'late' : 'ontime', originalRegime: 'new', regime: 'auto' },
  employers: [], houses: [], other: { dividendPeriods: ['', '', '', '', ''] }, trades: [], losses: {}, rates: {}, foreign: { holdings: [], accounts: [] },
  deductions: {}, taxes: {}, exempt: {}, ais: null, files: [], ticks: {},
});

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const today = () => new Date().toLocaleDateString('en-CA');
const niceDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${Number(d)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
const group = (v) => (v === '' || v == null ? '' : /[^\d.,\s₹$()−-]/.test(String(v)) ? String(v) : num(v).toLocaleString('en-IN', { maximumFractionDigits: 4 }));
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

let state, calc, issues, step = 'you', reads = [], shown = 40, undo = null, downloads = null;
const openRows = new Set();

/* ---------- state ---------- */
const get = (path) => path.split('.').reduce((o, k) => o?.[k], state);
function set(path, value) {
  const keys = path.split('.'), last = keys.pop();
  let o = state;
  keys.forEach((k, i) => { o = (o[k] ??= /^\d+$/.test(keys[i + 1] ?? last) ? [] : {}); });
  o[last] = value;
}
function recalc() {
  calc = computeReturn(withRates(state), rules);
  issues = runChecks(state, calc, rules, today());
  try { sessionStorage.setItem('itr-draft', JSON.stringify(state)); } catch { /* private window: the draft is just not kept */ }
}
function change(fn, message) {
  const before = JSON.stringify(state);
  fn(); draw();
  if (message) { undo = before; toast(message, true); }
}
let toastTimer;
function toast(message, canUndo) {
  $('toast').innerHTML = `<span>${esc(message)}</span>${canUndo ? '<button data-act="undo">Undo</button>' : ''}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').innerHTML = ''; }, canUndo ? 9000 : 4000);
}

/* ---------- form pieces ---------- */
const id = (p) => p.replace(/[^\w]/g, '-');
const money = (p, label, hint = '') => `<label class="f" for="${id(p)}"><span>${label}</span><div class="money"><input id="${id(p)}" data-p="${p}" data-k="money" inputmode="decimal" autocomplete="off" value="${esc(group(get(p)))}"></div>${hint && `<small>${hint}</small>`}</label>`;
const number = (p, label, hint = '') => `<label class="f" for="${id(p)}"><span>${label}</span><input id="${id(p)}" data-p="${p}" data-k="money" inputmode="decimal" autocomplete="off" value="${esc(group(get(p)))}">${hint && `<small>${hint}</small>`}</label>`;
const text = (p, label, hint = '') => `<label class="f" for="${id(p)}"><span>${label}</span><input id="${id(p)}" data-p="${p}" autocomplete="off" value="${esc(get(p))}">${hint && `<small>${hint}</small>`}</label>`;
const date = (p, label, hint = '') => `<label class="f" for="${id(p)}"><span>${label}</span><input type="date" id="${id(p)}" data-p="${p}" data-re value="${esc(get(p))}">${hint && `<small>${hint}</small>`}</label>`;
const select = (p, label, options, hint = '') => `<label class="f" for="${id(p)}"><span>${label}</span><select id="${id(p)}" data-p="${p}" data-re>${options.map(([v, t]) => `<option value="${esc(v)}"${String(get(p) ?? '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>${hint && `<small>${hint}</small>`}</label>`;
const check = (p, label, hint = '') => `<label class="tick" for="${id(p)}"><input type="checkbox" id="${id(p)}" data-p="${p}" data-re${get(p) ? ' checked' : ''}><span>${label}${hint && `<br><small class="soft">${hint}</small>`}</span></label>`;
const table = (head, rows, cls = 'stack') => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map((h) => `<th${h[0] === '>' ? ' class="n"' : ''}>${esc(h.replace(/^>/, ''))}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr${r.sum ? ' class="sum"' : ''}>${(r.cells || r).map((c, i) => `<td data-l="${esc(head[i].replace(/^>/, ''))}"${head[i][0] === '>' ? ' class="n"' : ''}>${typeof c === 'number' ? inr(c) : c?.html ?? esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const live = (name) => `<div data-live="${name}">${LIVE[name]()}</div>`;
const lead = (title, words) => `<div class="lead"><h2>${title}</h2><p class="soft">${words}</p></div>`;

/* ---------- always-visible result ---------- */
function drawResult() {
  const r = calc.result, n = calc.regimes.new, o = calc.regimes.old, blocked = !calc.form.form;
  const word = r.net < 0 ? 'Refund' : 'Tax to pay', doubt = issues.find((i) => i.doubt);
  const tax = (x) => x.afterRelief + x.lateFee, max = Math.max(tax(n), tax(o), 1);
  const bar = (x, name, usable) => `<div class="bar${calc.chosen === x.regime ? ' on' : ''}"><div><span>${name}${calc.chosen === x.regime ? ', used here' : usable ? '' : ', not open to this return'}</span><span>${inr(tax(x))}</span></div><i style="width:${Math.max(0.5, (tax(x) / max) * 100)}%"></i></div>`;
  $('result').innerHTML = `<div class="big"><small>${state.sample ? word + ' in this example' : word}</small>${inr(Math.abs(r.net))}</div>
    <div class="bars">${bar(n, 'Tax in the new regime', true)}${bar(o, 'Tax in the old regime', calc.oldAllowed)}</div>
    <p>${blocked ? '<b class="bad">This return needs a chartered accountant.</b> See Checks for the reason.' : `Your form is <b>${calc.form.form}</b>. ${inr(r.paid.total)} of tax is already paid.`} <a href="#taxes">How this is worked out</a></p>${doubt ? `<p><b class="bad">Do not rely on this figure yet.</b> ${esc(doubt.title)}. <a href="#checks">See Checks</a></p>` : ''}`;
  $('pill').textContent = `${r.net < 0 ? 'Refund' : 'To pay'} ${inr(Math.abs(r.net))}`;
  $('notice').innerHTML = state.sample ? '<p><b>This is a made-up example</b>, so you can see how it works.</p><button class="main" data-act="own">Start with my own details</button>' : '';
  $('reset').innerHTML = state.sample ? '' : '<button data-act="clear">Clear everything</button> <button class="plain" data-act="sample">Show the example</button>';
  const fixes = issues.filter((i) => i.level === 'fix').length;
  $('steps').innerHTML = STEPS.map(([k, t]) => `<a href="#${k}"${k === step ? ' aria-current="step"' : ''}>${t}${k === 'checks' && fixes ? `<b aria-label="${fixes} to fix">${fixes}</b>` : ''}</a>`).join('');
}

/* ---------- steps ---------- */
const V = {};
V.you = () => `${lead('About you', 'These answers decide which form you need and which rules apply.')}
<section><div class="grid">
${select('profile.filing', 'Which return is this?', [['ontime', 'First return, by 31 July 2026'], ['late', 'First return, filing late'], ['revised', 'Correcting a filed return']])}
${state.profile.filing === 'revised' ? select('profile.originalRegime', 'Regime in the return you filed', [['new', 'New regime'], ['old', 'Old regime']], 'After 31 July you can no longer switch to the old regime.') : ''}
${select('profile.age', 'Your age on 31 March 2026', [['below60', 'Below 60'], ['60to79', '60 to 79'], ['80plus', '80 or more']])}
${select('profile.residency', 'Residential status', [['ROR', 'Resident in India'], ['RNOR', 'Resident but not ordinarily resident'], ['NR', 'Non-resident']], 'Recently returned to India? You may be “not ordinarily resident”.')}
</div></section>
<section><h3>Did any of these apply between April 2025 and March 2026?</h3><div class="grid">
${check('profile.foreignAssets', 'I held foreign shares, funds or accounts', 'Includes RSUs and ESPP shares of a foreign employer.')}
${check('profile.fno', 'I traded F&amp;O or intraday', 'Counts as business income.')}
${check('profile.business', 'I had freelance or business income')}
${check('profile.propertySale', 'I sold land, a flat or a house')}
${check('profile.director', 'I was a director of a company')}
${check('profile.unlisted', 'I held shares of an unlisted company')}
${check('profile.esopDeferral', 'My start-up employer deferred tax on my ESOPs')}
${check('profile.tds194n', 'Tax was deducted when I withdrew cash')}
${check('profile.govtEmployee', 'I work for the central or a state government')}
</div></section>
<section class="box">${live('form')}</section>`;

V.documents = () => `${lead('Your documents', 'Add what you have. You see every figure before it goes into your return, and you can type anything that is missing.')}
<section><div class="drop" id="drop"><h3>Drop files here</h3><p class="soft">PDF, XLSX or CSV, up to 25 MB each</p><input type="file" id="files" multiple accept=".pdf,.xlsx,.csv,.txt"><label class="btn main" for="files">Choose files</label></div></section>
<section id="reads">${reads.map(readCard).join('')}</section>
${state.files?.length ? `<section><h3>Added to this return</h3>${table(['File', 'What it added'], state.files.map((f) => [f.name, f.note]))}</section>` : ''}
<section><h3>What to bring</h3>${table(['Document', 'Where to get it', 'What it fills in'], [
  ['Form 16, Parts A and B', 'Your employer, as PDF', 'Salary, exemptions, deductions, tax deducted'],
  ['Annual Information Statement (AIS)', 'On the portal: Services, then AIS. Download the PDF', 'Interest and dividends, and the figures the department compares you with'],
  ['Tax P&L or capital gains report', 'Your broker or mutual fund app, as XLSX or CSV, for April 2025 to March 2026', 'Every sale, sorted by type and holding period'],
  ['Foreign broker’s gains report', 'Your US broker, as CSV or XLSX', 'RSU, ESPP and share sales in dollars']])}
<p class="small soft">AIS and Form 16 PDFs are usually locked. The AIS password is normally your PAN in small letters followed by your date of birth as DDMMYYYY. It is used once to open the file and not kept.</p></section>`;

function readCard(r) {
  if (r.status === 'busy') return `<div class="box"><b>${esc(r.name)}</b><p>Reading…</p></div>`;
  if (r.status === 'password') return `<form class="box" data-open="${r.id}"><b>${esc(r.name)}</b><label class="f" for="pw-${r.id}"><span>${esc(r.message)}</span><input type="password" id="pw-${r.id}" autocomplete="off"></label><div class="row"><button class="main">Open</button><button type="button" data-act="drop-read" data-i="${r.id}">Skip this file</button></div></form>`;
  if (r.status === 'error') return `<div class="box"><b>${esc(r.name)}</b><p class="bad">${esc(r.message)}</p><div class="row"><button data-act="drop-read" data-i="${r.id}">Dismiss</button></div>${layoutHelp(r)}</div>`;
  const d = describeRead(r.read, rules);
  // Whatever could not be read can be typed in right here.
  const gaps = r.read.kind === 'form16' ? [['tds', 'Tax deducted by your employer'], ['salary', 'Salary, section 17(1)']].filter(([k]) => (r.read.values[k] == null && !(k === 'salary' && r.read.part === 'A')) || r.typed?.[k]) : [];
  return `<div class="box"><h3>${esc(d.title)}</h3><p class="soft">${esc(r.name)}</p>${d.notes.map((w) => `<p>${esc(w)}</p>`).join('')}${d.warnings.map((w) => `<p class="bad">${esc(w)}</p>`).join('')}${gaps.length ? `<div class="grid">${gaps.map(([k, label]) => `<label class="f" for="${r.id}-${k}"><span>${label}</span><div class="money"><input id="${r.id}-${k}" data-read="${r.id}" data-field="${k}" data-k="money" inputmode="decimal" autocomplete="off" value="${esc(group(r.read.values[k]))}"></div></label>`).join('')}</div>` : ''}${table(['Found', '>Amount'], d.rows.filter(([, , k]) => !r.typed?.[k]).map((x) => x.slice(0, 2)), '')}
    <p class="small">Compare these with the document before you add them.${state.sample ? ' The example will be cleared first.' : ''}</p><div class="row">${d.wrongYear ? `<button class="main" data-act="drop-read" data-i="${r.id}">Do not use</button><button class="plain" data-act="use-read" data-i="${r.id}">Add it anyway</button>` : `<button class="main" data-act="use-read" data-i="${r.id}">Add to my return</button><button data-act="drop-read" data-i="${r.id}">Do not use</button>`}</div>${layoutHelp(r)}</div>`;
}
const layoutHelp = (r) => (r.read?.lines || r.lines ? `<p class="small soft">Something missing or wrong? You can copy how the document is laid out and share it to get the reader fixed. Figures become 9s and names become x; only the standard form wording is kept.</p><div class="row"><button data-act="copy-layout" data-i="${r.id}">Copy the layout only</button></div>` : '');

V.income = () => `${lead('Income', 'Enter yearly totals before any deduction. Leave out what does not apply.')}
<section><h3>Salary or pension</h3>${state.employers.map((e, i) => `<div class="box"><div class="grid">
${text(`employers.${i}.name`, 'Employer')}${money(`employers.${i}.salary`, 'Salary, section 17(1)', 'Form 16 Part B, line 1(a)')}${money(`employers.${i}.perquisites`, 'Perquisites, section 17(2)', 'Line 1(b). RSUs that vested are here')}
${money(`employers.${i}.profits`, 'Profits in lieu of salary, 17(3)', 'Line 1(c)')}${money(`employers.${i}.exemptOld`, 'HRA, LTA and similar exemptions', 'Counted only in the old regime')}${money(`employers.${i}.exemptAlways`, 'Exempt gratuity, leave encashment', 'Counted in both regimes')}
${money(`employers.${i}.profTax`, 'Professional tax', 'Counted only in the old regime')}${money(`employers.${i}.tds`, 'Tax deducted by this employer', 'Form 16 Part A, total')}
</div><div class="row"><button class="plain" data-act="del" data-list="employers" data-i="${i}">Remove this employer</button></div></div>`).join('')}
<div class="row"><button data-act="add" data-list="employers">Add an employer</button></div></section>
<section><h3>House property</h3>${state.houses.map((h, i) => `<div class="box"><div class="grid">
${select(`houses.${i}.use`, 'How is it used?', [['self', 'I or my family live there'], ['let', 'Rented out']])}
${h.use === 'let' ? money(`houses.${i}.rent`, 'Rent for the year') + money(`houses.${i}.municipalTax`, 'Property tax you paid') : ''}
${money(`houses.${i}.interest`, 'Home loan interest, your share', h.use === 'let' ? 'Deducted in full from rent' : 'Counted only in the old regime, up to ₹2 lakh')}
${h.use === 'let' ? number(`houses.${i}.share`, 'Your share of the house, %', 'Leave empty if it is all yours') : ''}
</div><div class="row"><button class="plain" data-act="del" data-list="houses" data-i="${i}">Remove this house</button></div></div>`).join('')}
<div class="row"><button data-act="add" data-list="houses">Add a house</button></div></section>
<section><h3>Interest, dividends and other income</h3><div class="grid">
${money('other.savings', 'Savings account interest')}${money('other.deposits', 'Fixed and recurring deposit interest')}${money('other.refundInterest', 'Interest on an income tax refund')}${money('other.dividends', 'Dividends from Indian companies and funds')}
${state.profile.residency === 'ROR' ? money('other.foreignDividends', 'Foreign dividends, in rupees', 'Before tax was withheld abroad') + money('other.foreignInterest', 'Foreign interest, in rupees') + money('other.foreignTax', 'Foreign tax on these') : ''}
${money('other.misc', 'Any other taxable income')}</div></section>
<section><h3>When did you receive the dividends?</h3><p class="soft">The portal asks for this split. Include foreign dividends.</p><div class="grid">${rules.periods.map((p, i) => money(`other.dividendPeriods.${i}`, p.label.replace(/(\d+)\/(\d+)/g, (m, d, mo) => `${d} ${['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][mo]}`))).join('')}</div></section>
<section><h3>Income that is not taxed</h3><div class="grid">${money('exempt.interest', 'PPF and other tax-free interest')}${money('exempt.other', 'Other exempt income')}</div></section>`;

V.investments = () => {
  const n = state.trades.length, rates = ratesNeeded(state, rules), offer = holdingsFromTrades(state, rules);
  return `${lead('Investments', 'Shares, mutual funds, foreign shares and crypto you sold between 1 April 2025 and 31 March 2026.')}
<section><h3>Your gains by type</h3>${live('gains')}</section>
${rates.length ? `<section><h3>Exchange rates</h3><p class="soft">Use the State Bank of India TT buying rate for each date. If the bank was closed that day, use the working day before. A sale is converted at the rate for the end of the previous month.</p><div class="grid">${rates.map((r) => `<label class="f" for="rate-${id(r.key)}"><span>1 ${esc(r.currency)} on ${niceDate(r.date)}</span><div class="money"><input id="rate-${id(r.key)}" data-rate="${esc(r.key)}" inputmode="decimal" autocomplete="off" value="${esc(state.rates?.[r.key] ?? '')}"></div><small>For ${esc(r.why)}</small></label>`).join('')}</div></section>` : ''}
<section><h3>${n ? `${plural(n, 'sale')}` : 'No sales yet'}</h3>${n ? '' : '<p class="soft">Add your broker’s report on the Documents step, or enter sales one by one.</p>'}
<div>${state.trades.slice(0, shown).map(tradeRow).join('')}</div>
<div class="row">${n > shown ? `<button data-act="more">Show ${Math.min(100, n - shown)} more</button>` : ''}<button data-act="add" data-list="trades">Add a sale</button>${n ? '<button class="plain" data-act="wipe" data-list="trades">Remove all sales</button>' : ''}</div></section>
<section><h3>Losses from earlier years</h3><p class="soft">Only losses reported in a return that was filed on time. You will find them in Schedule CFL of last year’s return.</p><div class="grid">${money('losses.shortTerm', 'Short-term capital loss')}${money('losses.longTerm', 'Long-term capital loss')}${money('losses.house', 'House property loss', 'Usable only in the old regime')}</div></section>
${state.profile.residency === 'ROR' ? `<section><h3>Foreign shares held in 2025 (Schedule FA)</h3><p class="soft">List each lot you held at any time from 1 January to 31 December 2025, including lots you sold. RSUs count from the day they vest.</p>
${offer.length ? `<div class="row"><button class="main" data-act="fa-trades">Add ${plural(offer.length, 'lot')} from my sales</button></div>` : ''}
<div>${(state.foreign.holdings || []).map(holdingRow).join('')}</div><div class="row"><button data-act="add" data-list="foreign.holdings">Add a holding</button></div></section>
<section><h3>Foreign brokerage accounts (Schedule FA, table A2)</h3><div>${(state.foreign.accounts || []).map((a, i) => { const p = `foreign.accounts.${i}`; return `<div class="box"><div class="grid">${text(p + '.name', 'Institution')}${text(p + '.country', 'Country')}${text(p + '.address', 'Its address')}${text(p + '.zip', 'ZIP code')}${date(p + '.opened', 'Account opened on')}${money(p + '.peak', 'Highest balance in 2025')}${money(p + '.closing', 'Balance on 31 December 2025')}${money(p + '.credited', 'Amount credited in 2025')}</div><div class="row"><button class="plain" data-act="del" data-list="foreign.accounts" data-i="${i}">Remove this account</button></div></div>`; }).join('')}</div><div class="row"><button data-act="add" data-list="foreign.accounts">Add an account</button></div></section>` : ''}`;
};
const TYPES = Object.entries(ASSETS).map(([k, a]) => [k, a.label]);
function tradeRow(t, i) {
  const p = `trades.${i}`, key = 't' + i, foreign = t.currency && t.currency !== 'INR';
  const sym = foreign ? ` in ${esc(t.currency)}` : '';
  return `<details data-row="${key}"${openRows.has(key) ? ' open' : ''}><summary data-trade="${i}">${tradeSummary(i)}</summary>${openRows.has(key) ? `<div class="grid">
${text(p + '.name', 'Name')}${select(p + '.type', 'Type', TYPES)}${date(p + '.bought', 'Bought on', t.type === 'foreign' ? 'For RSUs, the vesting date' : '')}${date(p + '.sold', 'Sold on')}
${number(p + '.cost', 'Total cost' + sym, t.type === 'foreign' ? 'For RSUs, the market value at vesting' : '')}${number(p + '.sale', 'Total sale value' + sym)}${number(p + '.expenses', 'Brokerage and charges' + sym, 'Not STT')}${number(p + '.qty', 'Quantity')}
${t.type === 'foreign' ? select(p + '.currency', 'Currency', [['USD', 'US dollar'], ['EUR', 'Euro'], ['GBP', 'Pound sterling'], ['SGD', 'Singapore dollar'], ['CAD', 'Canadian dollar'], ['AUD', 'Australian dollar'], ['JPY', 'Japanese yen'], ['INR', 'Already in rupees']]) : ''}
${t.type === 'equity' && t.bought && t.bought <= rules.gains.grandfatherDate ? number(p + '.fmv2018', 'Price per share on 31 January 2018', 'The highest traded price that day, or the fund’s NAV') + text(p + '.isin', 'ISIN') : ''}
</div><button class="plain" data-act="del" data-list="trades" data-i="${i}">Remove this sale</button>` : ''}</details>`;
}
function tradeSummary(i) {
  const t = state.trades[i], a = calc.cg.rows[i];
  const why = a.problems[0];
  return `<b>${esc(t.name || 'Unnamed')}</b><b class="n">${a.usable ? inr(a.gain) : 'Left out'}</b><span class="small">${esc(ASSETS[t.type]?.label)}, ${t.bought ? niceDate(t.bought) : 'no date'} to ${t.sold ? niceDate(t.sold) : 'no date'}</span><span class="small n">${a.bucket === 'vda' ? '' : a.long ? 'Long-term' : 'Short-term'}</span>${why ? `<span class="small bad" style="grid-column:1/-1">${esc(why)}</span>` : ''}`;
}
function holdingRow(h, i) {
  const p = `foreign.holdings.${i}`, key = 'h' + i, v = holdingValues(h, state, rules), cur = esc(h.currency || 'USD');
  return `<details data-row="${key}"${openRows.has(key) ? ' open' : ''}><summary><b>${esc(h.name || 'New holding')}</b><b class="n">${inr(v.closing)}</b><span class="small">${h.acquired ? 'Acquired ' + niceDate(h.acquired) : 'Add the details'}</span><span class="small n">on 31 Dec 2025</span></summary>${openRows.has(key) ? `<div class="grid">
${text(p + '.name', 'Company')}${text(p + '.country', 'Country')}${text(p + '.address', 'Its address')}${text(p + '.zip', 'ZIP code')}${date(p + '.acquired', 'Acquired on')}${number(p + '.qty', 'Shares acquired')}${number(p + '.buyPrice', `Price per share that day, ${cur}`)}
${date(p + '.peakDate', 'Date of the highest value in 2025')}${number(p + '.peakPrice', `Price per share that day, ${cur}`)}${number(p + '.qtyEnd', 'Shares left on 31 December 2025')}${number(p + '.endPrice', `Price per share on 31 December, ${cur}`)}${money(p + '.dividends', 'Dividends in 2025, in rupees')}${money(p + '.proceeds', 'Sale proceeds in 2025, in rupees')}
</div><button class="plain" data-act="del" data-list="foreign.holdings" data-i="${i}">Remove this holding</button>` : ''}</details>`;
}

V.deductions = () => `${lead('Deductions', 'Enter what you actually paid. Limits are applied for you. Most of these count only in the old regime.')}
<section><h3>Counted in both regimes</h3><div class="grid">${money('deductions.npsEmployer', 'NPS paid by your employer', 'Section 80CCD(2), on Form 16')}${money('deductions.basicSalary', 'Basic salary and dearness allowance', 'Needed only for the NPS limit')}</div></section>
<section><h3>Counted only in the old regime</h3><div class="grid">
${money('deductions.c80', '80C investments', 'EPF, PPF, ELSS, life insurance, tuition fees, home loan principal. Up to ₹1.5 lakh')}${money('deductions.nps1b', 'Your own extra NPS', 'Section 80CCD(1B), up to ₹50,000')}
${money('deductions.healthSelf', 'Health insurance: you and your family', 'Section 80D')}${money('deductions.healthParents', 'Health insurance: your parents', 'Section 80D')}
${money('deductions.educationLoan', 'Education loan interest', 'Section 80E')}${money('deductions.donations', 'Donations: the eligible amount', 'Section 80G, after the 50% rule if it applies')}${money('deductions.otherOld', 'Other deductions', 'Such as 80DD, 80U or 80GG')}</div>
${check('deductions.parentsSenior', 'My parents are 60 or older')}</section>
<section><h3>What is allowed</h3>${live('deductions')}</section>`;

V.taxes = () => `${lead('Tax', 'Enter tax already paid. Tax deducted from salary is on the Income step.')}
<section><div class="grid">${money('taxes.tdsOther', 'Tax deducted by banks and others')}${money('taxes.tcs', 'Tax collected (TCS)', 'For example on money sent abroad')}${money('taxes.advance', 'Advance tax you paid')}${money('taxes.selfAssessment', 'Self-assessment tax you paid')}${state.profile.residency === 'ROR' && state.trades.some((t) => t.type === 'foreign') ? money('other.foreignTaxGains', 'Foreign tax on share sales', 'The US usually takes none') : ''}</div></section>
<section><h3>Regime</h3><div class="grid">${select('profile.regime', 'Which regime should this return use?', calc.oldAllowed ? [['auto', `Whichever is cheaper (${calc.cheaper} regime now)`], ['new', 'New regime'], ['old', 'Old regime']] : [['auto', 'New regime']], calc.oldAllowed ? '' : state.profile.filing === 'late' ? 'A return filed after the due date can only use the new regime.' : 'You filed in the new regime, and it cannot be changed after 31 July.')}</div></section>
<section><h3>How it adds up</h3>${live('compare')}</section>${state.employers.some((e) => e.f16) ? `<section><h3>Compared with your Form 16</h3>${live('form16')}</section>` : ''}`;

V.checks = () => `${lead('Checks', 'What the department will compare, and what still needs you.')}
<section>${live('issues')}</section>${state.ais ? `<section><h3>Your figures and the AIS</h3>${live('ais')}</section>` : ''}`;

V.filing = () => {
  const S = filingSheet(withRates(state), calc, rules);
  if (!S.length) return `${lead('Filing sheet', 'This return is outside what the tool covers.')}<section><div class="box">${calc.form.blocks.map((b) => `<p>${esc(b)}</p>`).join('')}</div></section>`;
  const fixes = issues.filter((i) => i.level === 'fix').length;
  return `${lead(`Filing sheet for ${calc.form.form}`, 'The same order as the portal. Open it in another window, copy each figure across and tick the section off.')}
${fixes ? `<section><div class="box"><p><b class="bad">${plural(fixes, 'thing')} to fix first.</b> The figures below may still change.</p><div class="row"><a class="btn" href="#checks">See the checks</a></div></div></section>` : ''}
<section><h3>Getting there</h3><ol><li>Log in at incometax.gov.in.</li><li>Choose e-File, Income Tax Returns, File Income Tax Return.</li><li>Pick assessment year 2026-27 and Online${state.profile.filing === 'ontime' ? '' : `, and section ${state.profile.filing === 'late' ? '139(4)' : '139(5)'}`}.</li><li>Choose Individual, then ${calc.form.form}, and select the schedules listed below.</li></ol>
<div class="row"><button class="main" data-act="copy-sheet">Copy the whole sheet</button><span class="soft" id="ticked">${tickCount(S)}</span></div></section>
<div class="sheet">${S.map(sheetSection).join('')}</div>
<section><h3>Before you submit</h3><ol><li>Compare the portal’s total income and tax with this sheet. If they differ, find out why before going on.</li><li>If tax is due, pay it on the portal and add the challan details.</li><li>Submit, then verify the return within 30 days with Aadhaar OTP or net banking. An unverified return does not count.</li></ol></section>`;
};
const tickCount = (S) => `${S.filter((s) => state.ticks?.[s.id]).length} of ${S.length} sections done`;
const plainNum = (v) => (typeof v === 'number' ? v.toLocaleString('en-IN').replace('-', '−') : esc(v));
function sheetSection(s) {
  const t = state.ticks?.[s.id];
  return `<section id="s-${s.id}"${t ? ' class="done"' : ''}><div class="lead"><h3>${esc(s.name)}</h3>${s.note ? `<p class="small soft">${esc(s.note)}</p>` : ''}<label class="tick" for="tick-${s.id}"><input type="checkbox" id="tick-${s.id}" data-tick="${s.id}"${t ? ' checked' : ''}><span>Done</span></label></div><div>
${s.rows.map((r) => (r.text != null ? `<div class="line text"><span>${esc(r.label)}</span><b>${esc(r.text)}</b></div>` : `<div class="line"><span class="r soft">${esc(r.ref)}</span><span>${esc(r.label)}</span><span class="v">${plainNum(r.value)}</span><button class="copy" data-copy="${esc(r.value)}" aria-label="Copy ${esc(r.label)}">Copy</button></div>`)).join('')}
${s.table ? `<div class="scroll"><table class="wide"><thead><tr>${s.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map((r) => `<tr>${r.map((c) => `<td${typeof c === 'number' ? ' class="n" style="text-align:left"' : ''}>${/^\d{4}-\d\d-\d\d$/.test(c) ? niceDate(c) : plainNum(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
${s.csv ? `<div class="row" style="margin-top:14px">${downloads || !self.claude ? '<button data-act="csv-save">Save the 112A file</button>' : ''}<button data-act="csv-copy">Copy the 112A file</button></div>` : ''}</div></section>`;
}

/* ---------- parts that follow the numbers while you type ---------- */
const LIVE = {
  form16: () => {
    const c = compareWithForm16(state, calc, rules);
    if (!c) return '<p class="soft">With more than one Form 16, each employer worked out tax on its own part only, so there is nothing to compare line by line.</p>';
    return table(['', '>Your employer', '>This return'], c.rows, '') + c.problems.map((x) => `<p><b class="bad">${esc(x.title)}.</b> ${esc(x.text)}</p>`).join('') + (c.reasons.length ? `<h4>Why they differ</h4><ul>${c.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : c.problems.length ? '' : '<p>They agree.</p>');
  },
  form: () => { const f = calc.form; return f.form ? `<h3>You need ${f.form}</h3><p>${f.why.length ? 'Because ' + esc(f.why.slice(0, 5).join('; ')) + '.' : 'The simplest form. Nothing you have entered needs more.'}</p>` : `<h3 class="bad">This return needs a chartered accountant</h3>${f.blocks.map((b) => `<p>${esc(b)}</p>`).join('')}`; },
  gains: () => {
    const r = calc.result, rows = Object.entries(BUCKETS).filter(([k]) => calc.cg.used.some((x) => x.bucket === k)).map(([k, label]) => [label, calc.cg.net[k], k === 'vda' ? r.vda : r.pots[k], k === 'stSlab' ? { html: 'Slab rate' } : r.tax.parts[k]]);
    if (!rows.length) return '<p class="soft">Nothing yet. Gains appear here as you add sales.</p>';
    const c = r.carryForward, cf = [c.shortTerm && `${inr(c.shortTerm)} short-term`, c.longTerm && `${inr(c.longTerm)} long-term`].filter(Boolean);
    return table(['Type', '>Gain or loss', '>After losses', '>Tax'], rows) + (cf.length ? `<p>Loss to carry forward: ${cf.join(' and ')}.</p>` : '');
  },
  deductions: () => {
    const rows = ['new', 'old'].flatMap((g) => calc.regimes[g].deductions.lines.map((l) => [`${l.section}: ${l.label}`, g === 'new' ? 'New' : 'Old', l.claimed, l.allowed]));
    return rows.length ? table(['Deduction', 'Regime', '>You entered', '>Allowed'], rows) : '<p class="soft">Nothing entered yet.</p>';
  },
  compare: () => {
    const n = calc.regimes.new, o = calc.regimes.old, rows = [];
    const add = (label, f, sum) => { const a = f(n), b = f(o); if (a || b || sum) rows.push(Object.assign([label, a, b], { sum })); };
    add('Salary, after standard deduction', (x) => x.salary.income); add('House property', (x) => (x.regime === 'new' ? Math.max(0, x.house.total) : x.house.total)); add('Interest, dividends, other', (x) => x.other.total);
    add('Gains, after losses', (x) => x.pots.stSlab + x.pots.st20 + x.pots.lt112 + x.pots.lt112A + x.vda); add('Deductions', (x) => -x.deductions.allowed); add('Total income', (x) => x.totalIncome, true);
    add('Tax at slab rates', (x) => x.tax.normalTax); add('Tax on gains at fixed rates', (x) => x.tax.specialTax); add('Rebate, section 87A', (x) => -x.tax.rebate); add('Surcharge', (x) => x.tax.surcharge); add('Cess, 4%', (x) => x.tax.cess);
    add('Foreign tax credit', (x) => -x.relief.total); add('Late filing fee', (x) => x.lateFee); add('Tax for the year', (x) => x.afterRelief + x.lateFee, true); add('Already paid', (x) => -x.paid.total);
    rows.push(Object.assign([n.net < 0 && o.net < 0 ? 'Refund' : n.net >= 0 && o.net >= 0 ? 'Tax to pay' : 'To pay (minus is a refund)', n.net < 0 && o.net < 0 ? -n.net : n.net, n.net < 0 && o.net < 0 ? -o.net : o.net], { sum: true }));
    return table(['', '>New regime', '>Old regime'], rows, '');
  },
  issues: () => (issues.length ? issues.map((i) => `<div class="issue ${i.level}"><span>${{ fix: 'Fix', look: 'Look at', note: 'Good to know' }[i.level]}</span><div><b>${esc(i.title)}</b><p class="soft">${esc(i.text)}</p></div>${i.step && i.level !== 'note' ? `<a class="btn" href="#${i.step}">Go to ${STEPS.find((s) => s[0] === i.step)[1]}</a>` : ''}</div>`).join('') : '<p>Nothing to fix.</p>'),
  ais: () => table(['Item', '>Yours', '>AIS', 'Result'], compareWithAis(state, calc.result).map((x) => [x.label, x.mine, x.ais, { html: x.ok ? 'Matches' : `<b class="bad">${inr(Math.abs(x.mine - x.ais))} ${x.mine < x.ais ? 'less' : 'more'}</b>` }])),
};

/* ---------- drawing ---------- */
function draw() {
  recalc();
  const focus = document.activeElement?.id;
  $('main').innerHTML = V[step]() + ends();
  drawResult();
  if (focus && $(focus) && document.activeElement !== $(focus)) $(focus).focus({ preventScroll: true });
}
function refresh() {
  recalc(); drawResult();
  for (const e of document.querySelectorAll('[data-live]')) e.innerHTML = LIVE[e.dataset.live]();
  for (const e of document.querySelectorAll('[data-trade]')) e.innerHTML = tradeSummary(Number(e.dataset.trade));
}
function ends() {
  const i = STEPS.findIndex((s) => s[0] === step), a = STEPS[i - 1], b = STEPS[i + 1];
  return `<div class="ends">${a ? `<a class="btn" href="#${a[0]}">Back</a>` : '<span></span>'}${b ? `<a class="btn main" href="#${b[0]}">Next: ${b[1]}</a>` : ''}</div>`;
}
function route(scroll) {
  const h = location.hash.slice(1), was = step;
  if (STEPS.some((s) => s[0] === h)) step = h;
  draw();
  $('steps').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  // Start each step at its top. The band above is kept in view only where there is room for both.
  if (scroll && was !== step) { const y = $('top').offsetHeight; if (scrollY > y || y > innerHeight * 0.55) scrollTo(0, y); }
}

/* ---------- events ---------- */
const NEW = {
  employers: () => ({ name: '' }), houses: () => ({ use: 'self' }), trades: () => ({ type: 'equity', name: '', currency: 'INR' }),
  'foreign.holdings': () => ({ currency: 'USD', country: 'United States of America', nature: 'Listed company' }), 'foreign.accounts': () => ({ country: 'United States of America' }),
};
async function read(files) {
  if (step !== 'documents') return;
  for (const file of files) {
    const r = { id: 'r' + Math.random().toString(36).slice(2, 8), name: file.name, file, status: 'busy' };
    reads.push(r); draw(); await tryRead(r);
  }
}
async function tryRead(r, password) {
  try { r.read = await readFile(r.file, password); r.status = 'ready'; r.file = null; } catch (e) {
    r.status = e.needsPassword ? 'password' : 'error'; r.message = e.message; r.lines = e.lines;
  }
  if (step === 'documents') draw();
}
async function copy(textToCopy, button) {
  try {
    await navigator.clipboard.writeText(textToCopy);
    if (button) { const was = button.textContent; button.textContent = 'Copied'; setTimeout(() => { button.textContent = was; }, 1400); }
  } catch { toast('Copying was blocked. Select the figure and copy it by hand.'); }
}
const ACT = {
  own: () => { change(() => { state = blank(); openRows.clear(); }, 'Example cleared'); location.hash = 'you'; },
  clear: (b) => { if (b.dataset.sure) { reads = []; change(() => { state = blank(); openRows.clear(); }, 'Everything cleared'); location.hash = 'you'; } else { b.dataset.sure = 1; b.textContent = 'Press again to clear'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Clear everything'; } }, 4000); } },
  sample: () => change(() => { state = structuredClone(sample); openRows.clear(); }, 'Showing the example'),
  undo: () => { if (undo) { state = JSON.parse(undo); undo = null; $('toast').innerHTML = ''; draw(); } },
  add: (b) => change(() => { const l = b.dataset.list; if (!get(l)) set(l, []); get(l).push(NEW[l]()); const i = get(l).length - 1; if (l === 'trades') { openRows.add('t' + i); shown = Math.max(shown, i + 1); } if (l === 'foreign.holdings') openRows.add('h' + i); }),
  del: (b) => change(() => { get(b.dataset.list).splice(Number(b.dataset.i), 1); openRows.clear(); }, 'Removed'),
  wipe: (b) => change(() => { set(b.dataset.list, []); openRows.clear(); }, 'All sales removed'),
  more: () => { shown += 100; draw(); },
  'fa-trades': () => change(() => { (state.foreign.holdings ??= []).push(...holdingsFromTrades(state, rules)); }, 'Added. Open each one to fill in the highest value.'),
  'drop-read': (b) => { reads = reads.filter((r) => r.id !== b.dataset.i); draw(); },
  'use-read': (b) => { const r = reads.find((x) => x.id === b.dataset.i); let note; reads = reads.filter((x) => x !== r); change(() => { if (state.sample) state = blank(); note = applyRead(state, r.read, r.name); }, 'Added to your return'); },
  'copy-layout': (b) => { const r = reads.find((x) => x.id === b.dataset.i); copy(maskedLayout(r.read?.lines || r.lines), b); },
  'copy-sheet': (b) => copy(sheetAsText(filingSheet(withRates(state), calc, rules), `${calc.form.form}, assessment year ${rules.ay}`), b),
  'csv-copy': (b) => copy(csv112A(calc.cg.used), b),
  'csv-save': async () => {
    const data = csv112A(calc.cg.used), filename = 'schedule-112A.csv';
    if (downloads) { try { await downloads.save({ filename, data: new Blob([data], { type: 'text/csv' }) }); } catch { toast('The file was not saved. You can copy it instead.'); } return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data], { type: 'text/csv' })), download: filename });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

function bind() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act],[data-copy]');
    if (b?.dataset.act) ACT[b.dataset.act](b); else if (b) copy(b.dataset.copy, b);
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.rate) { (state.rates ??= {})[t.dataset.rate] = num(t.value) || ''; refresh(); return; }
    if (t.dataset.tick) { (state.ticks ??= {})[t.dataset.tick] = t.checked; draw(); return; }
    if (t.dataset.read) { const r = reads.find((x) => x.id === t.dataset.read), k = t.dataset.field; (r.typed ??= {})[k] = true; r.read.values[k] = t.value.trim() === '' ? null : num(t.value); return; }
    if (!t.dataset.p) return;
    set(t.dataset.p, t.type === 'checkbox' ? t.checked : t.dataset.k === 'money' ? (t.value.trim() === '' ? '' : num(t.value)) : t.value);
    if ('re' in t.dataset && t.type !== 'date') {
      const m = t.dataset.p.match(/^trades\.(\d+)\.type$/);
      if (m) state.trades[m[1]].currency = t.value === 'foreign' ? 'USD' : 'INR';
      draw();
    } else refresh();
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'files') { read([...t.files]); return; }
    if (t.dataset.k === 'money') t.value = group(t.value === '' ? '' : num(t.value));
    if (t.type === 'date' && t.dataset.p) draw();
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = reads.find((x) => x.id === e.target.dataset.open);
    if (r) { const pw = $('pw-' + r.id).value; r.status = 'busy'; draw(); tryRead(r, pw); }
  });
  document.addEventListener('toggle', (e) => {
    const k = e.target.dataset?.row;
    if (!k || openRows.has(k) === e.target.open) return;
    if (e.target.open) { openRows.add(k); draw(); } else openRows.delete(k);
  }, true);
  for (const type of ['dragover', 'dragleave', 'drop']) document.addEventListener(type, (e) => {
    if (type !== 'dragleave') e.preventDefault();
    $('drop')?.classList.toggle('over', type === 'dragover');
    if (type === 'drop' && e.dataTransfer.files.length) read([...e.dataTransfer.files]);
  });
  addEventListener('hashchange', () => route(true));
}

function start(saved) {
  let draft = saved?.state;
  if (!draft) try { draft = JSON.parse(sessionStorage.getItem('itr-draft')); } catch { /* no draft */ }
  state = draft?.v === 1 ? { ...blank(), ...draft } : structuredClone(sample);
  bind(); route(false);
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ state }));
if (hot?.ready) hot.ready((d) => start(d)); else start(hot?.data);
self.claude?.use?.('downloads').then((d) => { downloads = d; if (d && step === 'filing') draw(); }).catch(() => {});
