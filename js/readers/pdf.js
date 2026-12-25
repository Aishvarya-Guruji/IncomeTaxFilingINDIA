// Turns a PDF into lines of text. The PDF library is only loaded when needed,
// and runs inside this page, so the file never leaves the browser.
let lib;
async function load() {
  if (!lib) {
    const [pdf, worker] = await Promise.all([import('../../vendor/pdf.min.js'), import('../../vendor/pdf.worker.min.js')]);
    globalThis.pdfjsWorker = worker;
    lib = pdf;
  }
  return lib;
}

export async function pdfLines(buffer, password) {
  const pdfjs = await load();
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  let doc;
  try { doc = await task.promise; } catch (e) {
    if (e?.name === 'PasswordException') throw Object.assign(new Error(e.code === 2 ? 'That password did not work.' : 'This PDF needs a password.'), { needsPassword: true });
    throw new Error('This PDF could not be read.');
  }
  const lines = [], pictures = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, 200); n++) {
      const page = await doc.getPage(n);
      const items = (await page.getTextContent()).items.filter((i) => i.str && i.str.trim());
      // Some employers fill Form 16 through form fields, which are kept apart from the page text.
      for (const f of await page.getAnnotations().catch(() => [])) {
        const value = f.subtype === 'Widget' && f.fieldType !== 'Sig' ? [f.fieldValue].flat().join(' ') : f.subtype === 'FreeText' ? f.contentsObj?.str : '';
        if (typeof value === 'string' && value.trim() && !f.password) items.push({ str: value.trim(), transform: [1, 0, 0, 1, f.rect[0], (f.rect[1] + f.rect[3]) / 2 - 3], width: f.rect[2] - f.rect[0], height: 8 });
      }
      if (items.reduce((t, i) => t + i.str.length, 0) < 40) {
        const ops = (await page.getOperatorList()).fnArray, { OPS } = pdfjs;
        if (ops.some((o) => [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].includes(o))) pictures.push(n);
      }
      // Work in the page as it is shown, so sideways pages read correctly.
      const [a, b, c, d, e, g] = page.getViewport({ scale: 1 }).transform;
      lines.push(...toLines(items.map((i) => { const [, , , , x, y] = i.transform; return { ...i, x: a * x + c * y + e, y: -(b * x + d * y + g) }; })));
      page.cleanup();
    }
  } finally { await task.destroy(); }
  return { lines, pictures };
}

// Groups text by height on the page, then left to right. A wide gap becomes a tab.
export function toLines(items) {
  const parts = items.map((i) => ({ s: i.str, x: i.x, y: i.y, w: i.width, h: i.height || 8 }));
  parts.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const p of parts) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - p.y) <= Math.max(2, p.h * 0.35)) row.parts.push(p); else rows.push({ y: p.y, parts: [p] });
  }
  return rows.map(({ parts: r }) => {
    r.sort((a, b) => a.x - b.x);
    let out = '', end = null;
    for (const p of r) {
      if (end != null) { const gap = p.x - end; out += gap > 9 ? '\t' : gap > 0.8 ? ' ' : ''; }
      out += p.s; end = p.x + p.w;
    }
    return out.replace(/ +/g, ' ').trim();
  });
}
