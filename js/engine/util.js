export const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v == null) return 0;
  const s = String(v).replace(/[₹$,\s]/g, '');
  const n = Number(/^\(.*\)$/.test(s) ? '-' + s.slice(1, -1) : s);
  return Number.isFinite(n) ? n : 0;
};
// Half away from zero, as Excel's ROUND does. The nudge absorbs floating point error (1.005 * 100).
export const round = (v) => Math.sign(v) * Math.round(Math.abs(v) + 1e-9) || 0;
export const round10 = (v) => round(v / 10) * 10;
export const pos = (v) => Math.max(0, v);
export const sum = (a, f = (x) => x) => a.reduce((t, x) => t + f(x), 0);

const pad = (n) => String(n).padStart(2, '0');
// Dates are ISO strings throughout, so they compare correctly as text.
export function addMonths(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const yy = Math.floor(total / 12), mm = total % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, last))}`;
}
export const inr = (v) => {
  const n = round(Math.abs(v));
  return (v < 0 && n ? '−' : '') + '₹' + n.toLocaleString('en-IN');
};
