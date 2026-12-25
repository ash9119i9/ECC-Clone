// Payroll of India: monthly calculation, posting to finance, bank transfer and payment.
import { deflateSync, inflateSync } from 'node:zlib';
import { r2, sum, pad, daysBetween, addDays } from '../../core/util.js';
import { ACC } from '../../setup/company.js';
import { post, clear } from '../../modules/fi-post.js';
import { ESI_LIMIT, WAGE, MOLGA, monthEnd } from './settings.js';
import { nextKey } from './plant.js';
import { UNPAID } from './people.js';

// A payroll result in cluster PCL2. SAP packs it in its own format. Here it is packed JSON, shown as hexadecimal text.
const packed = o => deflateSync(JSON.stringify(o), { level: 1 }).toString('hex').toUpperCase();
export const result = clustd => JSON.parse(inflateSync(Buffer.from(clustd, 'hex')).toString());

// Yearly income tax, new regime, by the financial year the month belongs to
const SLABS = { 2024: [[300000, 0], [700000, 5], [1000000, 10], [1200000, 15], [1500000, 20], [Infinity, 30]], 2025: [[400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [Infinity, 30]] }, FREE = { 2024: 700000, 2025: 1200000 };
export function yearlyTax(income, gjahr) {
  const y = +gjahr >= 2025 ? 2025 : 2024, x = Math.max(0, income - 75000); if (x <= FREE[y]) return 0;
  let tax = 0, from = 0; for (const [to, pct] of SLABS[y]) { if (x > from) tax += (Math.min(x, to) - from) * pct / 100; from = to; }
  return Math.round(Math.min(tax, x - FREE[y]) * (x > 5000000 ? 1.1 : 1) * 1.04); // surcharge above 50 lakh, 4 % cess
}
const professional = (gross, month) => gross > 10000 ? (month === '02' ? 300 : 200) : gross > 7500 ? 175 : 0; // Maharashtra
const group = (rows, k = 'PERNR') => { const m = new Map(); for (const r of rows) m.has(r[k]) ? m.get(r[k]).push(r) : m.set(r[k], [r]); return m; };

const nextMonth = m => addDays(monthEnd(m + '01'), 1).slice(0, 6), lastMonth = m => addDays(m + '01', -1).slice(0, 6);
const periodOf = (ctx, abkrs, month) => { const { gjahr, monat } = ctx.fiscal(abkrs === 'RX' ? '2000' : '1000', month + '01'); return { gjahr, monat, fpper: gjahr + monat }; };
// PA03 { abkrs, do: 'release' | 'exit' }: the control record. Released for payroll is status 1 and opens the next period, exit payroll is 3.
function control(ctx, p) {
  const { db } = ctx, k = { ABKRS: p.abkrs, VWSAZ: '01' }, t = db.one('T569V', k) || ctx.error('PG', '136', `Control record was not created (PA03) for payroll area ${p.abkrs}`);
  if (p.do === 'release') { if (t.STATE !== '3') ctx.error('PG', '555', `This action is not possible for status ${t.STATE} of payroll area ${p.abkrs}`); const next = +t.PABRP === 12 ? { PABRJ: String(+t.PABRJ + 1), PABRP: '01' } : { PABRP: pad(+t.PABRP + 1, 2) }; db.update('T569V', k, { ...next, STATE: '1' }); }
  else { if (t.STATE !== '1') ctx.error('PG', '555', `This action is not possible for status ${t.STATE} of payroll area ${p.abkrs}`); db.update('T569V', k, { STATE: '3' }); }
  return { abkrs: p.abkrs };
}
// Everything payroll reads about one month, as it is recorded today.
function monthData(ctx, abkrs, month) {
  const { db } = ctx, begda = month + '01', endda = monthEnd(begda), over = 'WHERE "MANDT"=? AND "BEGDA"<=? AND "ENDDA">=?', q = (sql, ...a) => db.query(sql, db.mandt, ...a), late = lastMonth(month); // overtime is paid a month later
  const single = q(`SELECT "PERNR","LGART","BETRG" FROM "PA0015" WHERE "MANDT"=? AND "BEGDA">=? AND "BEGDA"<=? UNION ALL SELECT "PERNR",'4070',"BETRG" FROM "PA0078" WHERE "MANDT"=? AND "ZAHLA"='0250' AND "ZAHLD">=? AND "ZAHLD"<=? ORDER BY 1,2`, begda, endda, ctx.db.mandt, begda, endda), free = db.select('T554S', { MOABW: MOLGA, ABKLA: UNPAID }).map(t => t.SUBTY);
  const loans = q(`SELECT "PERNR","TILBT" FROM "PA0045" ${over} AND "TILBG"<=? AND "DLEND">=? ORDER BY 1,"SUBTY","BEGDA"`, endda, begda, endda, begda); // loans with an instalment due in this month
  return { loans: group(loans), charges: db.count('T512W', { MOLGA, LGART: '/3F5' }) > 0, abkrs, month, begda, endda, days: +endda.slice(6), ...periodOf(ctx, abkrs, month), single: group(single),
    active: group(q(`SELECT "PERNR","BEGDA","ENDDA" FROM "PA0000" ${over} AND "STAT2"='3' ORDER BY 1,2`, endda, begda)), place: group(q(`SELECT "PERNR","BEGDA","ENDDA","BUKRS","KOSTL","PERSK","ABKRS","GSBER" FROM "PA0001" ${over} ORDER BY 1,2`, endda, begda)),
    pay: group(q(`SELECT "PERNR","BEGDA","ENDDA","LGA01","BET01","LGA02","BET02","LGA03","BET03","LGA04","BET04" FROM "PA0008" ${over} ORDER BY 1,2`, endda, begda)), more: group(q(`SELECT "PERNR","LGART","BETRG","BEGDA","ENDDA" FROM "PA0014" ${over} ORDER BY 1,2`, endda, begda)),
    unpaid: group(q(`SELECT "PERNR","BEGDA","ENDDA" FROM "PA2001" ${over} AND "AWART" IN (${free.map(x => `'${x}'`).join(',')})`, endda, begda)),
    extra: group(q(`SELECT "PERNR", SUM("CATSHOURS") h FROM "CATSDB" WHERE "MANDT"=? AND "WORKDATE">=? AND "WORKDATE"<=? AND "LGART"='2000' AND "STATUS"='30' GROUP BY 1`, late + '01', late + '31')) };
}
// Gross to net of one employee for one month: { rt, base, ... }, or nothing when there is nothing to pay. base is what is left for the employee.
function compute(d, pernr) {
  const { begda, endda, days } = d, o = d.place.get(pernr)?.at(-1); if (o?.ABKRS !== d.abkrs) return null;
  const inside = r => Math.max(0, daysBetween(r.BEGDA < begda ? begda : r.BEGDA, r.ENDDA > endda ? endda : r.ENDDA) + 1), on = d.active.get(pernr) || [], worked = Math.max(0, sum(on, inside) - sum(d.unpaid.get(pernr) || [], inside)), wt = new Map(), add = (l, v) => { v = Math.round(v); if (v) wt.set(l, (wt.get(l) || 0) + v); }; let basicFull = 0, monthly = 0;
  const rows = d.pay.get(pernr) || [], total = sum(rows, inside) || 1;
  for (const r of on.length ? rows : []) { const share = inside(r) / total * worked / days; basicFull = r.BET01; monthly = r.BET01 + r.BET02 + r.BET03 + r.BET04; for (const i of [1, 2, 3, 4]) add(r['LGA0' + i], r['BET0' + i] * share); }
  if (worked) for (const r of d.more.get(pernr) || []) if (inside(r) > days / 2) { add(r.LGART, r.BETRG); if (WAGE[r.LGART].kind === '+' && WAGE[r.LGART].more !== 'x') monthly += r.BETRG; }
  const hours = d.extra.get(pernr)?.[0].h; if (hours && basicFull) add('2000', hours * basicFull / 208 * 2); for (const r of d.single.get(pernr) || []) add(r.LGART, r.BETRG); if (worked) for (const r of d.loans.get(pernr) || []) add('/LRP', r.TILBT);
  const of = k => sum([...wt].filter(([l]) => WAGE[l].kind === k), x => x[1]), earned = of('+'); if (!earned) return null; const paid = m => sum([...wt].filter(([l]) => WAGE[l].kind === '+' && WAGE[l].more === m), x => x[1]), once = paid('s'), regular = earned - once - paid('x'), base = Math.min(wt.get('1000') || 0, 15000), pf = Math.round(base * 0.12), pension = Math.round(base * 0.0833);
  add('/101', earned); add('/3F1', pf); add('/3F3', pf - pension); add('/3F4', pension); if (monthly && monthly <= ESI_LIMIT) { add('/3E1', Math.ceil(regular * 0.0075)); add('/3E2', Math.ceil(regular * 0.0325)); }
  add('/3P1', professional(earned, d.month.slice(4))); const year = monthly * 12; add('/460', (yearlyTax(year, d.gjahr) / 12) * (monthly ? Math.min(1, worked / days) : 0) + yearlyTax(year + once, d.gjahr) - yearlyTax(year, d.gjahr));
  if (d.charges) { add('/3F5', base * 0.005); add('/3F6', base * 0.005); if (worked && ['06', '12'].includes(d.month.slice(4))) { add('/3L1', 25); add('/3L2', 75); } } // life insurance and office charges of the provident fund, and the welfare fund every half year
  // Deductions that are not laid down by law are taken only as far as the pay reaches
  const soft = [...wt.keys()].filter(l => WAGE[l].more === 'v').sort(); if (soft.length) { let left = earned - sum([...wt].filter(([l]) => WAGE[l].kind === '-' && WAGE[l].more !== 'v'), x => x[1]); for (const l of soft) { const v = Math.max(0, Math.min(left, wt.get(l))); left -= v; if (v) wt.set(l, v); else wt.delete(l); } }
  return { wt, base: r2(earned - of('-')), gross: earned, worked, o };
}
const amount = (r, l) => r.rt.find(x => x[0] === l)?.[1] || 0, baseOf = r => r2(amount(r, '/559') + amount(r, '/551') - amount(r, '/552'));
// Writes results: write one, or calculate past months again
function writer(ctx, p, d, t) {
  const { db } = ctx, past = new Map(), done = { n: 0 }, earliest = t.UABRJ + t.UABRP, last = new Map(db.query(`SELECT "PERNR" p, MAX("SEQNR") n FROM "HRPY_RGDIR" WHERE "MANDT"=? GROUP BY 1`, db.mandt).map(x => [x.p, +x.n]));
  const write = (pernr, m, x, rt, prev = '') => {
    const seqno = pad((last.get(pernr) || 0) + 1, 5), o = x.o; last.set(pernr, +seqno);
    db.insert('PCL2', { RELID: 'IN', SRTFD: pernr + seqno, SRTF2: 0, AEDTM: ctx.date, UNAME: ctx.user, PGMID: 'HINCALC0', VERSN: '06', CLUSTR: 1, CLUSTD: packed({ pernr, seqno, prev, abkrs: p.abkrs, month: p.month, fpper: m.fpper, begda: m.begda, endda: m.endda, bukrs: o.BUKRS, kostl: o.KOSTL, persk: o.PERSK, days: x.worked, rt: [...rt] }) });
    db.insert('HRPY_RGDIR', { PERNR: pernr, SEQNR: seqno, ABKRS: p.abkrs, FPPER: m.fpper, FPBEG: m.begda, FPEND: m.endda, IABKRS: p.abkrs, IPERM: '01', INPER: d.fpper, IPEND: d.endda, JUPER: o.BUKRS, SRTZA: 'A', RUNDT: ctx.date, RUNTM: ctx.time, PERMO: '01', PAYDT: m.paydt || m.endda, MOLGA, CALCD: 'X', ...(m.payty && { PAYTY: m.payty, BONDT: m.endda }) });
  };
  // The months before that have to be calculated again. Returns the difference for the employee, or null when it is more than this month's pay: then it waits.
  const again = (pernr, from, pays, to = p.month) => {
    const list = []; let diff = 0;
    for (let m = from; m < to; m = nextMonth(m)) {
      if (periodOf(ctx, p.abkrs, m).fpper < earliest) continue; if (!past.has(m)) past.set(m, monthData(ctx, p.abkrs, m)); const x = past.get(m), old = db.select('HRPY_RGDIR', { PERNR: pernr, FPPER: x.fpper, SRTZA: 'A' }, { limit: 1 })[0], now = old && compute(x, pernr); if (!now) continue;
      const was = result(db.one('PCL2', { RELID: 'IN', SRTFD: pernr + old.SEQNR }).CLUSTD), same = rt => JSON.stringify(rt.filter(y => !['/551', '/552', '/559'].includes(y[0]) && y[1]).sort()); if (same([...now.wt]) === same(was.rt)) continue;
      const sent = amount(was, '/559'), carry = amount(was, '/552'), open = r2(now.base + carry - sent); diff = r2(diff + now.base - baseOf(was)); list.push({ x, old, now, rt: [...now.wt, ...[['/552', carry], ['/559', sent], ['/551', open]].filter(y => y[1])] });
    }
    if (pays + diff < 0) return null;
    for (const l of list) { db.update('HRPY_RGDIR', { PERNR: pernr, FPPER: l.x.fpper, SRTZA: 'P' }, { SRTZA: 'O' }); db.update('HRPY_RGDIR', { PERNR: pernr, SEQNR: l.old.SEQNR }, { SRTZA: 'P' }); write(pernr, l.x, l.now, l.rt, l.old.SEQNR); done.n++; } return diff;
  };
  return { write, again, done };
}
/* PC00_M40_CALC { abkrs, month: 'YYYYMM' } -> { people, gross, net, again }
   Pays everyone who was employed in the month, and leavers with a single payment in it. Employees with a change that reaches into months already paid
   get these months calculated again: the old result becomes P, the new one A, and the difference (/551) is paid with this month (/552).
   People who have left are not selected any more, so a leaving that is entered late does not claim money back by itself. */
function calculate(ctx, p) {
  const { db } = ctx, t = db.one('T569V', { ABKRS: p.abkrs, VWSAZ: '01' }), d = monthData(ctx, p.abkrs, p.month); if (t?.STATE !== '1' || t.PABRJ + t.PABRP !== d.fpper) ctx.error('PG', '555', `This action is not possible for status ${t?.STATE} of payroll area ${p.abkrs}`);
  const { write, again, done } = writer(ctx, p, d, t), changed = new Map(db.query(`SELECT "PERNR" p, "RRDAT" d FROM "PA0003" WHERE "MANDT"=? AND "RRDAT">'00000000' AND "RRDAT"<="ABRDT"`, db.mandt).map(x => [x.p, x.d]));
  let people = 0, gross = 0, net = 0;
  for (const pernr of [...new Set([...d.active.keys(), ...d.single.keys()])].sort()) {
    const x = compute(d, pernr); if (!x) continue; const since = d.active.has(pernr) && changed.get(pernr), diff = since ? again(pernr, since.slice(0, 6), x.base) : 0, pays = r2(x.base + (diff || 0));
    write(pernr, d, x, [...x.wt, ...[['/552', diff], ['/559', pays]].filter(y => y[1])]); db.update('PA0003', { PERNR: pernr }, { ABRDT: d.endda, ...(since && diff !== null && { RRDAT: '' }), AEDTM: ctx.date, UNAME: ctx.user }); people++; gross += x.gross; net += pays;
  }
  if (!people) ctx.error('PN', '805', 'No employees selected'); return { people, gross: r2(gross), net: r2(net), again: done.n };
}
/* PUOC_40 { pernr, from: 'YYYYMM' } -> { run, amount }: a correction outside the monthly run, between two of them. The past months up to the last one paid are calculated again,
   and the difference is paid by a result of its own (payment type C). run is the name of this run, for its posting and transfer: month, C and a number. */
function correction(ctx, p) {
  const { db } = ctx, abkrs = db.one('PA0003', { PERNR: p.pernr }) && db.select('PA0001', { PERNR: p.pernr, ENDDA: '99991231' })[0]?.ABKRS || ctx.error('PG', '044', `No data exists for personnel number ${p.pernr}`), t = db.one('T569V', { ABKRS: abkrs, VWSAZ: '01' }); if (t.STATE !== '3') ctx.error('PG', '555', `This action is not possible for status ${t.STATE} of payroll area ${abkrs}`);
  const q = db.one('T549Q', { PERMO: '01', PABRJ: t.PABRJ, PABRP: t.PABRP }), month = q.BEGDA.slice(0, 6); if (!db.count('PEVST', { TYPE: 'PP', NAME: abkrs + month })) ctx.error('3G', '243', 'Document has not been posted');
  const n = db.count('HRPY_RGDIR', { INPER: t.PABRJ + t.PABRP, IABKRS: abkrs, PAYTY: 'C' }) + 1;
  const run = `${month}C${n}`, d = monthData(ctx, abkrs, month), { write, again } = writer(ctx, { ...p, abkrs, month: run }, d, t), diff = again(p.pernr, p.from, Infinity, nextMonth(month)), o = d.place.get(p.pernr)?.at(-1); if (!(diff > 0)) ctx.error('3G', '614', 'No transfer data for personnel number/wage type');
  write(p.pernr, { fpper: '000000', begda: ctx.date, endda: ctx.date, paydt: ctx.date, payty: 'C' }, { o, worked: 0 }, [['/552', diff], ['/559', diff]]); db.update('PA0003', { PERNR: p.pernr }, { RRDAT: '', AEDTM: ctx.date, UNAME: ctx.user }); return { abkrs, run, amount: diff };
}
// All results that were calculated with a month and payroll area, past months that were calculated again included.
export const results = (ctx, abkrs, month) => ctx.db.query(`SELECT c."CLUSTD" x FROM "HRPY_RGDIR" r JOIN "PCL2" c ON c."CLIENT"=r."MANDT" AND c."RELID"='IN' AND c."SRTFD"=r."PERNR"||r."SEQNR" AND c."SRTF2"=0 WHERE r."MANDT"=? AND r."INPER"=? AND r."IABKRS"=? ORDER BY r."PERNR", r."SEQNR"`, ctx.db.mandt, periodOf(ctx, abkrs, month.slice(0, 6)).fpper, abkrs).map(r => result(r.x)).filter(r => r.month === month);
export const current = r => !r.prev;

/* PC00_M99_CIPE { abkrs, month, budat } -> { runid, docnum, belnr }. Turns the results into one accounting document: costs by account and cost centre, liabilities as one line each.
   Which wage type goes to which symbolic account is in T52EL and T52EK, the account in T030. A month that was calculated again is posted with its new result (A) minus the old one (P).
   PPOIX: line of a result -> line of the run. PPOPX: the same for old results. PPDIX: line of the run -> line of the document. */
function posting(ctx, p) {
  const { db } = ctx, name = `${p.abkrs}${p.month}`; if (db.count('PEVST', { TYPE: 'PP', NAME: name })) ctx.error('3G', '046', `Posting run PP ${name} already exists`);
  const list = results(ctx, p.abkrs, p.month); if (!list.length) ctx.error('PN', '009', 'No payroll results'); if (p.month.length === 6 && db.one('T569V', { ABKRS: p.abkrs, VWSAZ: '01' }).STATE !== '3') ctx.error('PG', '555', `This action is not possible for status ${db.one('T569V', { ABKRS: p.abkrs, VWSAZ: '01' }).STATE} of payroll area ${p.abkrs}`);
  const runid = nextKey(db, 'PEVST', 'RUNID', 10), docnum = nextKey(db, 'PPDHD', 'DOCNUM', 10), bukrs = list[0].bukrs, account = new Map(db.select('T030', { KTOPL: 'RPCA', KTOSL: ['HRC', 'HRF'] }).map(t => [t.KTOSL + t.BWMOD.trim() + t.KOMOK.trim(), t.KONTS])), grouping = new Map(db.select('T503', { MOLGA }).map(t => [t.PERSK, t.KONTY])), kinds = new Map(db.select('T52EK').map(t => [t.SYMKO.trim(), t.KOART.trim()])), rules = new Map(), lines = new Map();
  for (const t of db.select('T52EL', { MOLGA }, { order: 'LGART, SEQNO' })) { const l = rules.get(t.LGART) || []; l.push({ sym: t.SYMKO.trim(), sign: t.SIGN === '-' ? -1 : 1, kind: kinds.get(t.SYMKO.trim()) }); rules.set(t.LGART, l); }
  const parts = r => { // the posting lines of one result
    const out = []; r.rt.forEach(([lgart, v], i) => { for (const w of rules.get(lgart) || []) { const momag = w.kind === 'C' ? grouping.get(r.persk) : '', hkont = account.get(w.kind === 'C' ? 'HRC' + w.sym + momag : 'HRF' + w.sym) || ctx.error('3G', '282', `No entry in table T030 for symbolic account ${w.sym}`), kostl = w.kind === 'C' ? r.kostl : '', key = hkont + kostl; let l = lines.get(key); if (!l) lines.set(key, l = { n: lines.size + 1, hkont, kostl, ktosl: 'HR' + w.kind, v: 0 }); out.push({ l, w, momag, lgart, i, v: w.sign * v }); } }); return out;
  };
  db.insert('PEVST', { TYPE: 'PP', RUNID: runid, NAME: name });
  for (const r of list) {
    parts(r).forEach((x, n) => { x.l.v = r2(x.l.v + x.v); db.insert('PPOIX', { PERNR: r.pernr, SEQNO: r.seqno, ACTSIGN: 'A', RUNID: runid, POSTNUM: n + 1, SPPRC: '', RTLINE: x.i + 1, KOART: x.w.kind, MOMAG: x.momag, KOMOK: x.w.sym, TSLIN: x.l.n, LGART: x.lgart, BETRG: x.v, WAERS: 'INR', SWRETROACT: r.prev ? 'X' : '' }); });
    if (r.prev) parts(result(db.one('PCL2', { RELID: 'IN', SRTFD: r.pernr + r.prev }).CLUSTD)).forEach((x, n) => { x.l.v = r2(x.l.v - x.v); db.insert('PPOPX', { PERNR: r.pernr, SEQNO: r.prev, RUNID: runid, POSTNUM: n + 1, TSLIN: x.l.n, ACTSIGN: 'P' }); });
  }
  const text = `${p.month.length > 6 ? 'Pay correction' : 'Payroll'} ${p.month.slice(4, 6)}/${p.month.slice(0, 4)}`, doc = [...lines.values()].filter(l => l.v), fi = post(ctx, { bukrs, blart: 'PY', bldat: p.budat, budat: p.budat, xblnr: name, bktxt: text, awtyp: 'HRPAY', awkey: docnum, glvor: 'HRP1', lines: doc.map(l => ({ shkzg: l.v > 0 ? 'S' : 'H', hkont: l.hkont, wrbtr: Math.abs(l.v), kostl: l.kostl || undefined, zuonr: name, sgtxt: text })) });
  const { gjahr, monat } = ctx.fiscal(bukrs, p.budat); db.insert('PPDHD', { DOCNUM: docnum, DOCTYP: 'D', GLVOR: 'HRP1', BUKRS: bukrs, BUDAT: p.budat, BLDAT: p.budat, GJAHR: gjahr, MONAT: monat, XBLNR: name, BLART: 'PY', EVTYP: 'PP', RUNID: runid });
  doc.forEach((l, i) => { db.insert('PPDIT', { DOCNUM: docnum, DOCLIN: i + 1, ITTYP: 'S', BUKRS: bukrs, SGTXT: text, KTOSL: l.ktosl, HKONT: l.hkont, KOSTL: l.kostl, ZUONR: name, CURTP: '00', WAERS: 'INR', WRBTR: l.v }); db.insert('PPDIX', { EVTYP: 'PP', RUNID: runid, LINUM: l.n, DOCNUM: docnum, DOCLIN: i + 1 }); });
  return { runid, docnum, ...fi };
}
// PC00_M99_CDTA { abkrs, month, zaldt }: one bank transfer per employee, for the file that goes to the bank.
function transfer(ctx, p) {
  const { db } = ctx, list = results(ctx, p.abkrs, p.month).filter(current), laufi = p.month.length > 6 ? p.abkrs + p.month.slice(4, 7) + (+p.month.slice(7)).toString(36).toUpperCase() /* LAUFI has 6 characters: the tenth correction of a month is A */ : p.abkrs + pad(p.month.slice(4), 3) + 'P'; if (!list.length) ctx.error('PN', '009', 'No payroll results'); if (db.select('REGUH', { LAUFD: ctx.date, LAUFI: laufi }, { limit: 1 }).length) ctx.error('FZ', '913', `Run ID ${laufi} already exists for run date ${ctx.date}`);
  const banks = group(db.query(`SELECT "PERNR","EMFTX","BANKL","BANKN","BKORT","BKPLZ" FROM "PA0009" WHERE "MANDT"=? AND "BEGDA"<=? AND "ENDDA">=? ORDER BY 1`, db.mandt, p.zaldt, p.zaldt)), rows = [];
  for (const r of list) { const b = banks.get(r.pernr)?.[0], net = amount(r, '/559'); if (!b || !net) continue; rows.push({ LAUFD: ctx.date, LAUFI: laufi, ZBUKR: r.bukrs, EMPFG: r.pernr, PERNR: r.pernr, SEQNR: r.seqno, WAERS: 'INR', ZNME1: b.EMFTX, ZORT1: b.BKORT, ZPSTL: b.BKPLZ, ZLAND: 'IN', ZBNKS: 'IN', ZBNKL: b.BANKL, ZBNKY: b.BANKL, ZBNKN: b.BANKN, ZALDT: p.zaldt, RZAWE: 'T', RBETR: -net, RWBTR: -net, ABSBU: r.bukrs, VALUT: p.zaldt, DORIGIN: 'HR-PY' }); }
  for (const x of rows) db.insert('REGUH', x); return { laufd: ctx.date, laufi, payments: rows.length, amount: r2(-sum(rows, x => x.RBETR)) };
}
// F-07 { bukrs, hkont, budat, upto, only }: pays the open items of a balance sheet account and clears them. only: just those with this assignment.
function pay(ctx, p) {
  const { db } = ctx, items = db.select('BSIS', { BUKRS: p.bukrs, HKONT: p.hkont, AUGDT: '', AUGBL: '', BUDAT: { op: '<=', v: p.upto || p.budat }, ...(p.only && { ZUONR: p.only }) }, { order: 'GJAHR, BELNR, BUZEI' }), due = r2(sum(items, i => i.SHKZG === 'H' ? i.DMBTR : -i.DMBTR)); if (!(due > 0)) ctx.error('F5', '170', 'No open items were found');
  const text = p.text || 'Payment', d = post(ctx, { bukrs: p.bukrs, blart: 'SA', bldat: p.budat, budat: p.budat, xblnr: p.xblnr, bktxt: text, lines: [{ shkzg: 'S', hkont: p.hkont, wrbtr: due, zuonr: p.xblnr, sgtxt: text }, { shkzg: 'H', hkont: ACC.bank, wrbtr: due, zuonr: p.xblnr, sgtxt: text }] });
  clear(ctx, [...items.map(i => ({ table: 'BSIS', bukrs: i.BUKRS, belnr: i.BELNR, gjahr: i.GJAHR, buzei: i.BUZEI })), { table: 'BSIS', bukrs: p.bukrs, belnr: d.belnr, gjahr: d.gjahr, buzei: '001' }], { augbl: d.belnr, augdt: p.budat }); return { ...d, amount: due };
}
export const handlers = { PA03: control, PC00_M40_CALC: calculate, PC00_M99_CIPE: posting, PC00_M99_CDTA: transfer, PUOC_40: correction, 'F-07': pay };
