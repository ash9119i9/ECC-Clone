// Values as people read them: 23 Dec 2026, 1,40,339.34 for rupees, no leading zeros.
import { ALPHA } from './fields.js';
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), nf = new Map();
const num = (n, min, max, loc) => { const k = `${min}|${max}|${loc}`; if (!nf.has(k)) nf.set(k, new Intl.NumberFormat(loc, { minimumFractionDigits: min, maximumFractionDigits: max })); return nf.get(k).format(Object.is(n, -0) ? 0 : n).replace('-', '\u2212'); };
export const money = (n, cur = 'INR', dec = 2) => num(n, dec, dec, cur === 'INR' ? 'en-IN' : 'en-GB');
export const short = (n, cur = 'INR') => { const a = Math.abs(n), [d, u] = cur !== 'INR' ? (a >= 1e6 ? [1e6, ' million'] : [1, '']) : a >= 1e7 ? [1e7, ' crore'] : a >= 1e5 ? [1e5, ' lakh'] : [1, '']; return money(n / d, cur, d === 1 ? 0 : 2) + u; };
export const qty = (n, max = 3) => num(n, 0, max, 'en-IN');
export const date = d => /^\d{8}$/.test(d ?? '') && d > '00000000' ? d === '99991231' ? 'No end' : `${+d.slice(6)} ${MON[+d.slice(4, 6) - 1] ?? d.slice(4, 6)} ${d.slice(0, 4)}` : '';
export const month = d => `${MON[+d.slice(4, 6) - 1]} ${d.slice(0, 4)}`;
export const time = t => /^\d{6}$/.test(t ?? '') && t > '000000' ? `${t.slice(0, 2)}:${t.slice(2, 4)}` : '';
export const bare = v => String(v).replace(/^0+(?=.)/, '');
export const isAlpha = f => ALPHA.has(f.domain) || /^(AUGBL|MBLNR|BELNR|PRUEFLOS|RSNUM)$/.test(f.name);
// What a person typed for a key field, as SAP stores it.
export const store = (f, v) => { v = String(v).trim(); return /^\d+$/.test(v) && (f.type === 'NUMC' || isAlpha(f) || f.name === 'ANLN2') ? v.padStart(f.len, '0') : ['XUBNAME', 'USNAM', 'PROGNAME', 'AGR_NAME'].includes(f.domain) || f.len <= 12 ? v.toUpperCase() : v; };
export const kindOf = f => f.type === 'DATS' ? 'date' : f.type === 'TIMS' ? 'time' : f.type === 'CURR' ? 'cur' : f.type === 'QUAN' ? 'qty' : f.num ? 'num' : 'text';
export function plain(f, v) {
  if (v === null || v === undefined || v === '') return '';
  const k = kindOf(f); if (k === 'date') return date(v); if (k === 'time') return time(v); if (k === 'cur') return money(v); if (k === 'qty') return qty(v); if (k === 'num') return qty(v, 5);
  if (f.type === 'NUMC') return /^0*$/.test(v) ? '' : f.len === 4 && v > '1900' ? v : bare(v); return isAlpha(f) && /^\d+$/.test(v) ? bare(v) : String(v);
}
// 2026-11-30, 30.11.2026, 30 Nov 2026, 2026-11 or 2026. `end` picks the last day of a month or year.
export function readDate(s, end = false) {
  s = s.trim(); let a; const ok = (y, mo, d) => { const x = new Date(Date.UTC(y, mo - 1, d)); return x.getUTCMonth() === mo - 1 && x.getUTCDate() === +d ? `${y}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}` : null; };
  if ((a = /^(\d{4})-?(\d\d)-?(\d\d)$/.exec(s))) return s === '99991231' ? s : ok(+a[1], +a[2], +a[3]); if ((a = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s))) return ok(+a[3], +a[2], +a[1]);
  if ((a = /^(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})$/i.exec(s))) return ok(+a[3], MON.findIndex(x => x.toLowerCase() === a[2].toLowerCase()) + 1, +a[1]);
  if ((a = /^(\d{4})-(\d\d)$/.exec(s))) return ok(+a[1], +a[2], end ? new Date(Date.UTC(+a[1], +a[2], 0)).getUTCDate() : 1); if (/^\d{4}$/.test(s)) return s + (end ? '1231' : '0101'); return null;
}
// Password hashes, the same fields the connector refuses (connector/auth.js). Kept here so that the screens start without loading the areas.
export const isSecret = (table, field) => /^(USR02|USH02|USRPWDHISTORY)$/.test(table) && /^(BCODE|OCOD\d|PASSCODE|PWDSALTEDHASH)$/.test(field);
