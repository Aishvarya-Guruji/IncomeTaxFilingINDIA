// Reads .csv and .xlsx files into plain rows of cells, without any library.
import { num } from '../engine/util.js';

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.slice(0, 5000);
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim()));
}

const MAX_PART = 60e6; // stops a file that unpacks to an absurd size
async function inflate(bytes) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_PART) { reader.cancel(); throw new Error('This spreadsheet is too large to read.'); }
    parts.push(value);
  }
  return new Blob(parts).text();
}

async function unzip(buffer, wanted) {
  const v = new DataView(buffer), u8 = new Uint8Array(buffer), out = {};
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a valid .xlsx file.');
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    if (wanted.test(name)) {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      const data = u8.subarray(start, start + size);
      out[name] = method === 0 ? new TextDecoder().decode(data) : await inflate(data);
    }
    p += 46 + nameLen + skip;
  }
  return out;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m));
const texts = (xml) => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unxml(m[1])).join('');
const attr = (tag, name) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? unxml(m[1]) : ''; };
const colOf = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function readXlsx(buffer) {
  const z = await unzip(buffer, /^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/);
  if (!z['xl/workbook.xml']) throw new Error('This is not a valid .xlsx file.');
  const shared = [...(z['xl/sharedStrings.xml'] || '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => texts(m[1]));
  const rels = Object.fromEntries([...(z['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [attr(m[1], 'Id'), attr(m[1], 'Target')]));
  const sheets = [];
  for (const m of z['xl/workbook.xml'].matchAll(/<(?:\w+:)?sheet\b([^>]*)>/g)) {
    const target = (rels[attr(m[1], 'r:id')] || '').replace(/^\/?(xl\/)?/, 'xl/');
    const xml = z[target];
    if (!xml) continue;
    const rows = [];
    for (const r of xml.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const at = Number(attr(r[1], 'r')) - 1, row = [];
      let next = 0;
      for (const c of (r[2] || '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = attr(c[1], 'r'), type = attr(c[1], 't'), col = ref ? colOf(ref) : next;
        const raw = (c[2] || '').match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
        let val = '';
        if (type === 's') val = shared[Number(raw)] ?? '';
        else if (type === 'inlineStr') val = texts(c[2] || '');
        else if (raw != null) val = type === 'str' || type === 'e' || type === 'b' || type === 'd' ? unxml(raw) : Number(raw);
        if (col < 500) row[col] = typeof val === 'string' ? val.trim() : val;
        next = col + 1;
      }
      const i = Number.isFinite(at) && at >= 0 ? at : rows.length;
      if (i < 200000) rows[i] = Array.from(row, (x) => x ?? '');
    }
    sheets.push({ name: attr(m[1], 'name'), rows: Array.from(rows, (r) => r ?? []) });
  }
  return sheets;
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => {
  y = Number(y); m = Number(m); d = Number(d);
  if (y < 100) y += 2000;
  if (!(y > 1950 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate())) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
// monthFirst: whether 03/04/2025 means 4 March (US brokers) or 3 April.
export function toDate(v, monthFirst = false) {
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(v)) {
    const n = Math.floor(Number(v));
    if (n < 20000 || n > 70000) return '';
    const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5);
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v ?? '').trim();
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return iso(m[1], m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3})[a-z]*[-/., ]+(\d{2,4})/))) return iso(m[3], MON[m[2].toLowerCase()], m[1]);
  if ((m = s.match(/^([A-Za-z]{3})[a-z]*[ -.](\d{1,2}),?[ -](\d{4})/))) return iso(m[3], MON[m[1].toLowerCase()], m[2]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) return monthFirst ? iso(m[3], m[1], m[2]) : iso(m[3], m[2], m[1]);
  return '';
}
export const looksNumeric = (v) => typeof v === 'number' || (/\d/.test(String(v)) && /^[\s₹$(−-]*[\d,]*\.?\d*\)?\s*$/.test(String(v)));
export { num };
