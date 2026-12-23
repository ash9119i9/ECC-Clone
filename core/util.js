export const r2 = n => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
export const r3 = n => Math.round(n * 1000) / 1000;
export const pad = (n, l) => String(n).padStart(l, '0');
export const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
// Dates are strings YYYYMMDD, times HHMMSS, as in SAP.
const utc = d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)));
export const ymd = x => `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1, 2)}${pad(x.getUTCDate(), 2)}`;
export const addDays = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return ymd(x); };
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const weekday = d => utc(d).getUTCDay(); // 0 is Sunday
// Fiscal year variant V3: April is period 1. March 2026 is period 12 of 2025.
export const fiscal = (d, periv = 'V3') => {
  if (periv === 'K4') return { gjahr: d.slice(0, 4), monat: d.slice(4, 6) }; // calendar year
  if (periv !== 'V3') throw new Error(`Fiscal year variant ${periv} is not built`);
  const m = +d.slice(4, 6), y = +d.slice(0, 4); return m >= 4 ? { gjahr: String(y), monat: pad(m - 3, 2) } : { gjahr: String(y - 1), monat: pad(m + 9, 2) }; };

// Random numbers that repeat for the same seed. fork(name) gives an independent stream, so a change in one part doesn't move the others.
export class Rng {
  constructor(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); this.seed = String(seed); this.s = h >>> 0; }
  fork(name) { return new Rng(this.seed + '/' + name); }
  next() { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[Math.floor(this.next() * a.length)]; }
  weighted(pairs) { let x = this.next() * sum(pairs, p => p[1]); for (const [v, w] of pairs) if ((x -= w) < 0) return v; return pairs.at(-1)[0]; }
  shuffle(a) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = this.int(0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  // Draws from measured percentiles: [[0.05, 1.2], [0.5, 10], ...]. Between two points it goes in a straight line.
  quantile(ps) { const u = this.next(); if (u <= ps[0][0]) return ps[0][1]; for (let i = 1; i < ps.length; i++) if (u <= ps[i][0]) { const [a, x] = ps[i - 1], [b, y] = ps[i]; return x + (y - x) * (u - a) / (b - a); } return ps.at(-1)[1]; }
}
