// Pieces that several screens share.
import { url } from '../engine.js';
import { fiscal, sum } from '../../core/util.js';
import { money, month, qty as count, short } from '../format.js';
const cur = (k, label, sql, hint = '') => ({ k, label, hint, type: 'cur', sql, own: true });
export { cur };
export const amount = (f = 'DMBTR', label = 'Amount') => ({ ...cur('AMOUNT', label, `CASE t.SHKZG WHEN 'H' THEN -t.${f} ELSE t.${f} END`, f), own: f === 'DMBTR' });
export const debit = cur('DEBIT', 'Debit', "CASE t.SHKZG WHEN 'S' THEN t.DMBTR END", 'DMBTR'), credit = cur('CREDIT', 'Credit', "CASE t.SHKZG WHEN 'H' THEN t.DMBTR END", 'DMBTR');
export const due = { k: 'DUE', label: 'Due on', hint: 'ZFBDT + days', type: 'date', sql: "CASE WHEN t.SHKZG='H' OR t.REBZG<>'' THEN due(t.ZFBDT,t.ZBD1T,t.ZBD2T,t.ZBD3T) ELSE t.ZFBDT END" };
export const dueD = { ...due, sql: due.sql.replace("'H'", "'S'") };
export const qty = (k, label, sql, unit, hint = '') => ({ k, label, hint, type: 'qty', sql, unit });
// Price conditions: percentages are kept as tenths, and the base is an amount or a quantity.
const cond = (k, label, fn) => ({ k, label, hint: k, num: true, fn });
export const conditions = ['KPOSN:Item, STUNR:Step, KSCHL', cond('KBETR', 'Rate', r => r.KRECH === 'A' ? count(r.KBETR / 10) + ' %' : `${money(r.KBETR)} ${r.WAERS}`), cond('KPEIN', 'Per', r => r.KPEIN ? `${r.KPEIN} ${r.KMEIN}` : ''), cond('KAWRT', 'Base', r => r.KRECH === 'C' ? `${count(r.KAWRT)} ${r.KMEIN}` : money(r.KAWRT)), 'KWERT'];
const P16 = Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(2, '0'));
export const status = (e, objnr) => e.rows('JEST', { OBJNR: objnr, INACT: '' }).map(x => e.one('TJ02T', { ISTAT: x.STAT, SPRAS: 'E' })?.TXT30 || (/^E/.test(x.STAT) ? null : x.STAT)).filter(Boolean).slice(0, 8);

// Months of a ledger account (GLT0), a supplier (LFC1) or a customer (KNC1).
const monthCols = [{ k: 'Y', label: 'Year', hint: 'GJAHR' }, { k: 'M', label: 'Month' }, { k: 'P', label: 'Period', hint: 'MONAT', num: true }, { ...cur('D', 'Debit'), sql: undefined }, { ...cur('C', 'Credit'), sql: undefined }, { ...cur('B', 'Balance'), sql: undefined }];
const label = (e, bukrs, y, p) => { const k4 = e.one('T001', { BUKRS: bukrs })?.PERIV === 'K4', n = Math.min(+p, 12), mo = k4 ? n : (n + 2) % 12 + 1; return month(`${k4 || n <= 9 ? y : +y + 1}${String(mo).padStart(2, '0')}01`) + (+p > 12 ? ' (closing)' : ''); };
export const months = { cols: monthCols, rows(e, r) {
  const out = []; if (r.SAKNR) { const all = e.rows('GLT0', { BUKRS: r.BUKRS, RACCT: r.SAKNR }, { limit: 500 }), ys = [...new Set(all.map(x => x.RYEAR))].sort(); for (const y of ys) { const of = d => all.filter(x => x.RYEAR === y && x.DRCRK === d), S = of('S'), H = of('H'), neg = x => -Math.abs(x); let b = sum([...S, ...H], x => x.HSLVT); if (b) out.push({ Y: y, M: 'Brought forward', P: 0, B: b, BUKRS: r.BUKRS }); for (const p of P16) { const d = sum(S, x => x['HSL' + p]), c = sum(H, x => neg(x['HSL' + p])); if (d || c) { b += d + c; out.push({ Y: y, M: label(e, r.BUKRS, y, p), P: +p, D: d, C: -c, B: b, BUKRS: r.BUKRS }); } } } }
  else for (const x of e.rows(r.LIFNR ? 'LFC1' : 'KNC1', r.LIFNR ? { LIFNR: r.LIFNR } : { KUNNR: r.KUNNR }, { order: 'BUKRS,GJAHR' })) { let b = x.UMSAV; if (b) out.push({ Y: x.GJAHR, M: 'Brought forward', P: 0, B: b, BUKRS: x.BUKRS }); for (const p of P16) { const d = x[`UM${p}S`], c = x[`UM${p}H`]; if (d || c) { b += d - c; out.push({ Y: x.GJAHR, M: `${label(e, x.BUKRS, x.GJAHR, p)}`, P: +p, D: d, C: c, B: b, BUKRS: x.BUKRS }); } } }
  return out.reverse();
} };
// Plan and actual by year and cost element, from the controlling totals COSP and COSS.
const WK = P16.map(p => `WKG0${p}`).join('+');
export const costs = { cols: [{ k: 'GJAHR', label: 'Year', hint: 'GJAHR' }, { k: 'KSTAR', label: 'Cost element', hint: 'KSTAR', mean: 'KSTAR' }, { k: 'plan', label: 'Plan', hint: 'WRTTP 01', type: 'cur' }, { k: 'act', label: 'Actual', hint: 'WRTTP 04', type: 'cur' }, { k: 'diff', label: 'Over plan', type: 'cur' }], rows: (e, r) => costRows(e, r.OBJNR).map(x => ({ ...x, BUKRS: r.BUKRS })) };
export function costRows(e, objnr) {
  const by = new Map(); for (const t of ['COSP', 'COSS']) if (objnr && e.names.has(t)) for (const x of e.all(`SELECT GJAHR, KSTAR, WRTTP, SUM(${WK}) n FROM "${t}" WHERE MANDT='800' AND LEDNR IN ('00','0','') AND OBJNR=? AND WRTTP IN ('01','04') GROUP BY 1,2,3`, objnr)) { const k = x.GJAHR + x.KSTAR; if (!by.has(k)) by.set(k, { GJAHR: x.GJAHR, KSTAR: x.KSTAR, plan: 0, act: 0 }); by.get(k)[x.WRTTP === '01' ? 'plan' : 'act'] += x.n; }
  return [...by.values()].map(x => ({ ...x, diff: x.act - x.plan })).filter(x => x.act || x.plan).sort((a, b) => b.GJAHR.localeCompare(a.GJAHR) || Math.abs(b.act) - Math.abs(a.act));
}
// What a partner owes or is owed, from the open items, with a link to them.
export function openItems(e, t, key, v, code) {
  if (!e.has(t)) return []; const sign = t === 'BSIK' ? 'H' : 'S', rows = e.all(`SELECT SUM(CASE SHKZG WHEN '${sign}' THEN DMBTR ELSE -DMBTR END) n, COUNT(*) c, SUM(CASE WHEN SHKZG='${sign}' AND due(ZFBDT,ZBD1T,ZBD2T,ZBD3T)<? THEN DMBTR ELSE 0 END) late, BUKRS b FROM "${t}" WHERE MANDT='800' AND "${key}"=? GROUP BY BUKRS`, e.today, v), w = e.companyCurrency(rows[0]?.b), n = sum(rows, x => x.n ?? 0), late = sum(rows, x => x.late ?? 0);
  return [[t === 'BSIK' ? 'We owe' : 'They owe', short(n, w), `${sum(rows, x => x.c)} open items`, `${url(code)}?${key}=${v.replace(/^0+/, '')}`], ['Overdue', short(late, w), 'on ' + e.dateToday(), `${url(code)}?${key}=${v.replace(/^0+/, '')}&DUE=..${e.yesterday()}`]];
}
export const fiscalOf = (e, bukrs, d) => fiscal(d, e.one('T001', { BUKRS: bukrs })?.PERIV); export { money, short, url };
