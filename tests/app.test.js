// The installed app must contain every file, or it breaks when there is no internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('the offline list has every file the page uses, and nothing that does not exist', () => {
  const listed = [...read('sw.js').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  const needed = ['index.html', 'manifest.json', ...['css', 'icons', 'js', 'vendor'].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true }).map((f) => path.join(d, f)))]
    .filter((f) => fs.statSync(path.join(root, f)).isFile() && !f.endsWith('.txt'));
  assert.deepEqual([...listed].sort(), needed.sort());
});

test('the app manifest is valid and its icons are the size they claim', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.ok(m.name && m.short_name.length <= 12 && m.start_url === './' && m.display === 'standalone');
  for (const i of m.icons) {
    const png = fs.readFileSync(path.join(root, i.src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
});

test('the page loads nothing from other websites', () => {
  for (const f of ['index.html', 'css/app.css', 'js/ui.js', 'js/install.js']) assert.doesNotMatch(read(f), /(?:src|href)="https?:|url\(["']?https?:|import\(?['"]https?:/, f);
});
