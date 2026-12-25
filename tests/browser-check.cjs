// End-to-end check in a real browser: node tests/browser-check.cjs [folder for screenshots]
// Needs Playwright, and the site served on port 8123.
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const out = process.argv[2], url = process.env.URL || 'http://localhost:8123/', fx = (f) => path.join(__dirname, 'fixtures', f);
(async () => {
  const b = await chromium.launch(), errors = [];
  const open = async (o) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/ERR_/.test(m.text()) && errors.push(m.text())); await p.goto(url); await p.waitForSelector('.big'); return p; };
  const steps = ['you', 'documents', 'income', 'investments', 'deductions', 'taxes', 'checks', 'filing'];
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await Promise.all([['desktop', { viewport: { width: 1280, height: 860 } }], ['pane', { viewport: { width: 700, height: 860 }, colorScheme: 'dark' }], ['phone', { viewport: { width: 360, height: 780 } }]].map(async ([name, o]) => {
    const p = await open(o);
    for (const s of steps) {
      await p.evaluate((h) => { location.hash = h; }, s); await p.waitForFunction((h) => document.querySelector('.steps [aria-current]')?.hash === '#' + h, s);
      assert.equal(await wide(p), 0, `${name} ${s} scrolls sideways`);
      assert.ok(!/undefined|NaN|\[object/.test(await p.innerText('body')), `${name} ${s} shows a raw value`);
      if (out) await p.screenshot({ path: `${out}/${name}-${s}.png`, fullPage: name !== 'desktop' || s !== 'you' });
    }
  }));

  const p = await open({ viewport: { width: 1100, height: 900 } });
  await p.click('text=Start with my own details');
  assert.match(await p.innerText('.big'), /₹0/);
  await p.evaluate(() => { location.hash = 'documents'; }); await p.waitForSelector('#files', { state: 'attached' });
  await p.setInputFiles('#files', ['form16-style.pdf', 'zerodha-style.xlsx', 'us-broker-style.csv', 'ais-style.pdf'].map(fx));
  await p.waitForSelector('input[type=password]', { timeout: 20000 });
  await p.fill('input[type=password]', 'wrong'); await p.click('button:text-is("Open")'); await p.waitForSelector('text=That password did not work');
  await p.fill('input[type=password]', 'test-only-password'); await p.click('button:text-is("Open")'); await p.waitForSelector('text=Annual Information Statement >> nth=0');
  await p.waitForFunction(() => document.querySelectorAll('[data-act=use-read]').length === 4);
  if (out) await p.screenshot({ path: `${out}/flow-documents.png`, fullPage: true });
  for (let i = 0; i < 4; i++) await p.click('[data-act=use-read] >> nth=0');
  const st = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('itr-draft')));
  let s = await st();
  assert.equal(s.employers[0].salary, 3200000); assert.equal(s.employers[0].tds, 757000); assert.equal(s.trades.length, 6); assert.equal(s.other.savings, 14250); assert.equal(s.houses[0].interest, 200000);
  assert.ok(!JSON.stringify(s).includes('test-only-password'), 'the password is never kept');
  // The employer's calculation is set beside this one
  await p.evaluate(() => { location.hash = 'taxes'; }); await p.waitForSelector('text=Compared with your Form 16'); assert.match(await p.innerText('[data-live=form16]'), /Your employer used the old regime/);
  if (out) await p.locator('main').screenshot({ path: `${out}/flow-tax.png` });
  // The file had intraday and F&O trades, so it must be refused until the person unticks it
  await p.evaluate(() => { location.hash = 'filing'; }); await p.waitForSelector('text=outside what the tool covers');
  await p.evaluate(() => { location.hash = 'you'; }); await p.uncheck('#profile-fno');
  await p.evaluate(() => { location.hash = 'investments'; });
  const before = await p.innerText('.big');
  const rates = p.locator('[data-rate]'); assert.equal(await rates.count(), 3);
  for (let i = 0; i < 3; i++) await rates.nth(i).fill('85');
  assert.notEqual(await p.innerText('.big'), before, 'the result follows the rates while typing');
  await p.click('[data-act=fa-trades]'); s = await st(); assert.equal(s.foreign.holdings.length, 2); assert.equal(s.foreign.holdings[0].proceeds, 127500);
  await p.click('text=Undo'); s = await st(); assert.equal(s.foreign.holdings.length, 0);
  // Typing keeps focus and does not lose characters
  await p.evaluate(() => { location.hash = 'income'; }); await p.click('#other-misc'); await p.keyboard.type('123456'); assert.equal(await p.inputValue('#other-misc'), '123456');
  await p.keyboard.press('Tab'); assert.equal(await p.inputValue('#other-misc'), '1,23,456');
  // Changing step while scrolled down starts the next step at its top
  await p.evaluate(() => { scrollTo(0, 99999); location.hash = 'deductions'; }); await p.waitForSelector('#deductions-c80');
  assert.ok(await p.evaluate(() => document.querySelector('main h2').getBoundingClientRect().top) > 40, 'the step title is visible');
  // Names from files cannot become markup
  await p.evaluate(() => { location.hash = 'investments'; }); await p.click('[data-act=add][data-list=trades]');
  const n = (await st()).trades.length - 1; await p.fill(`#trades-${n}-name`, '<img src=x onerror=window.bad=1>'); await p.selectOption(`#trades-${n}-type`, 'crypto');
  assert.equal(await p.evaluate(() => window.bad), undefined);
  // A figure the reader could not find can be typed into the card
  await p.evaluate(() => { location.hash = 'documents'; }); await p.setInputFiles('#files', fx('form16-picture.pdf')); await p.waitForSelector('text=only a picture');
  await p.click('.box .money input'); await p.keyboard.type('180000');
  if (out) await p.locator('#reads').screenshot({ path: `${out}/flow-typed.png` });
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']); await p.click('text=Copy the layout only');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /section 17\(1\) \| 9999999\.99/);
  const jobs = (await st()).employers.length; await p.click('[data-act=use-read]'); s = await st(); assert.equal(s.employers.length, jobs + 1); assert.equal(s.employers.at(-1).tds, 180000);
  // The same file again must not count twice
  await p.setInputFiles('#files', fx('form16-sideways.pdf')); await p.click('[data-act=use-read]'); s = await st(); assert.equal(s.employers.length, jobs + 1); assert.ok(!JSON.stringify(s).includes('"lines"'), 'document text is not kept');
  await p.reload(); await p.waitForSelector('.big'); assert.equal((await st()).trades.length, n + 1, 'the draft survives a reload');
  await p.click('text=Clear everything'); await p.click('text=Press again to clear'); assert.equal((await st()).trades.length, 0);
  // Everything comes from this site, including the font and its rupee sign
  const c = await b.newContext({ viewport: { width: 390, height: 800 } }), q = await c.newPage(), outside = [];
  q.on('pageerror', (e) => errors.push('offline: ' + e.message)); q.on('request', (r) => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await q.goto(url); await q.evaluate(() => navigator.serviceWorker.ready); await q.waitForFunction(() => navigator.serviceWorker.controller);
  assert.ok(await q.evaluate(async () => { await document.fonts.ready; return [...document.fonts].every((f) => f.status === 'loaded'); }), 'the font is loaded');
  assert.ok(await q.isVisible('#install'), 'the install help is shown');
  if (out) await q.locator('footer').screenshot({ path: `${out}/phone-install.png` });
  // With the internet off it still opens, and still reads a PDF
  await c.setOffline(true); await q.reload(); await q.waitForSelector('.big'); await q.click('text=Start with my own details');
  await q.evaluate(() => { location.hash = 'documents'; }); await q.setInputFiles('#files', fx('form16-style.pdf')); await q.waitForSelector('[data-act=use-read]'); await q.click('[data-act=use-read]');
  assert.equal((await q.evaluate(() => JSON.parse(sessionStorage.getItem('itr-draft')))).employers[0].salary, 3200000);
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  console.log('browser check passed'); await b.close();
})().catch((e) => { console.error(e.message || e); process.exit(1); });
