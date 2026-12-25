// The years before December 2024. Their documents were archived, as in every old system: the monthly totals stay (GLT0, KNC1, LFC1, COSP), the line items are gone.
// What was not paid or cleared on 30 November 2024 could not be archived, so those documents are still there.
// Everything is worked out backwards. The balances of 30 November 2024 are known: stock, assets, open items. Each month before gets its own balanced entries, and what is left over is the opening balance of the first year.
import { readFileSync } from 'node:fs';
import { ACC } from '../setup/company.js';
import { addDays, fiscal, pad, r2, sum } from '../core/util.js';
import { carryForwardGl, carryForwardVendors, exchangeRate, MONTHS, PARTNER } from '../modules/fi-post.js';
import { taxLines } from '../modules/fi.js';

const acc = n => pad(n, 10), FIRST = 2022, KOKRS = '1000';
const T = { gstIn: ['154010', '154011', '154012'].map(acc), gstOut: ['175010', '175011', '175012'].map(acc), foreign: acc(171000), group: acc(141000), loan: acc(165000), credit: acc(165100), interest: acc(240000), interestCredit: acc(240100), semi: acc(790000), semiUse: acc(405000), output: acc(895000), cogs: acc(893015), cogsTrade: acc(893025), trade: acc(310000), wip: acc(793000), wipChange: acc(893000), orderPrice: acc(281500), trading: acc(800100), received: acc(191910), adjust: acc(191101), bonus: acc(432000), discount: acc(888000), export: acc(800200), groupSales: acc(800300), contracts: acc(804000), tax: acc(290000), taxOwed: acc(177000), taxPaid: acc(155000), outgoing: acc(113105) };
// Every ratio is the one of the year from April 2025, see ratios.js.
const RATIO = JSON.parse(readFileSync(new URL('./ratios.json', import.meta.url)));
// Net sales in the year from April 2025 are about this much, each year before was smaller.
const SIZE = { 1000: { sales: 1363e6, growth: 1.06, bank: 45e6, credit: 45e6, capital: 120e6, dividend: 16e6 }, 2000: { sales: 260e6, growth: 1.05, bank: 12e6, credit: 2e6, capital: 10e6, dividend: 0 } };
// Other costs that come with a vendor bill, the rest is paid straight from the bank. The shares are used for the unpaid bills of the opening, too.
const share = (b, a) => RATIO[b].share[+a] || 0, BILLED = [417000, 451000, 470000, 471000, 472000, 473000, 474050, 474000, 475000, 476000, 477000, 478000, 478100], DIRECT = [440000, 440100, 474100, 478500, 479000, 271000, 870000];
export const COSTS = [...BILLED.map(a => [a, share('1000', a), share('2000', a), 'V']), ...DIRECT.map(a => [a, share('1000', a), share('2000', a), 'B'])];
const SEASON = [0.93, 0.96, 0.98, 0.96, 0.95, 1.03, 1.0, 0.97, 1.03, 1.0, 1.03, 1.16];
const only = (db, t, row) => { const f = db.table(t).byName, o = {}; for (const k in row) if (f[k] && row[k] && !/^0+$/.test(row[k])) o[k] = row[k]; return o; }, hit = (w, id) => ({ BUKRS: w.BUKRS, BELNR: w.BELNR, GJAHR: w.GJAHR, ...id });

export function past(sys, c) {
  const { db } = sys, eve = addDays(c.start, -1), r = sys.rng.fork('past'), ctx = { db, sys, date: eve, time: '235000', user: sys.users.batch, error: (a, b, t) => { throw new Error(`The past: ${a}${b} ${t}`); } };
  const work = () => { const known = new Map(c.companies.map(x => [x.bukrs, closing(db, x.bukrs)])); archive(db, eve); ownDates(sys, c, eve, r.fork('dates'), ctx); const mate = []; for (const { bukrs } of c.companies) receiptsGone(db, eve, bukrs, r.fork('receipts' + bukrs)); for (const { bukrs } of c.companies) months(sys, bukrs, eve, r.fork('months' + bukrs), ctx, known.get(bukrs), mate); reported(db, eve); }; if (sys.inLuw) work(); else sys.batch(work);
}

// The archive runs. Every autumn a weekend is used for it. In November 2025 all documents up to 30 November 2024 went out of the system.
export const archiveRuns = { 20211120: '31.03.2020', 20221119: '31.03.2021', 20231118: '31.03.2022', 20241109: '31.03.2023', 20251129: '30.11.2024' };
export function archiving(sys, day, upto) {
  const r = sys.rng.fork('archive' + day), who = i => ({ user: sys.users.batch, date: day, time: pad(20 + Math.floor(i / 6), 2) + pad(i * 9 % 60, 2) + pad(r.int(5, 55), 2) });
  [['FI_DOCUMNT', !upto.endsWith('2024') ? '1000 2000 ' : '1000 2000 3000 ', 46000, 5200], ['MM_MATBEL', '', 33000, 3100], ['MM_EKKO', '', 9800, 7400], ['MM_REBEL', '', 8600, 6900], ['SD_VBAK', '', 9200, 8100], ['RV_LIKP', '', 11800, 5600], ['SD_VBRK', '', 12100, 6200], ['EC_PCA_ITM', '', 88000, 1100]].forEach(([object, companies, n, size], i) => { const all = Math.round(n * (0.9 + r.next() * 0.2)), files = []; for (let left = all; left > 0; left -= 20000) { const k = Math.min(left, 20000); files.push([k, k * size + r.int(0, size)]); } const x = sys.run('SARA', who(i), { object, sysid: 'PRD', variant: 'YEARLY', comments: `${companies}to ${upto}`, files }); if (!x.ok) throw new Error('Archiving: ' + x.message); });
}

// ---------- What was archived completely ----------
// The entries that only brought balances into the system. Asset accounts keep their index rows: they are not open item accounts, and the asset reports read them.
function archive(db, eve) {
  const docs = db.query(`SELECT "BUKRS","BELNR","GJAHR","AWTYP","AWKEY" FROM "BKPF" WHERE "MANDT"=? AND "BUDAT"<=? AND "BUKRS" IN ('1000','2000') AND ("BKTXT" LIKE 'Opening balance%' OR "TCODE"='OASV' OR ("AWTYP"='MKPF' AND "BLART"='WA'))`, db.mandt, eve);
  for (const d of docs) {
    const id = hit(d);
    for (const l of db.select('BSEG', id, { fields: ['BUZEI', 'KOART', 'HKONT', 'AUGDT', 'AUGBL', 'ZUONR'] })) for (const t of ['BSIS', 'BSAS']) { const k = { ...id, HKONT: l.HKONT, AUGDT: l.AUGDT, AUGBL: l.AUGBL, ZUONR: l.ZUONR, BUZEI: l.BUZEI }; if (l.KOART === 'A' || db.one('SKB1', { BUKRS: d.BUKRS, SAKNR: l.HKONT })?.MITKZ === 'A') db.update(t, k, { XARCH: 'X' }); else db.delete(t, k); }
    for (const t of ['BSEG', 'BSET', 'BKPF']) db.delete(t, id);
    const ref = { AWTYP: d.AWTYP, REFDOCNR: d.AWKEY.slice(0, 10), AWORG: d.AWKEY.slice(10) };
    for (const l of db.select('GLPCA', ref)) { const p = l.POPER.slice(1), k = { RLDNR: '8A', RYEAR: l.RYEAR, RBUKRS: l.RBUKRS, RPRCTR: l.RPRCTR, RHOART: l.RHOART, RACCT: l.RACCT, RTCUR: l.RTCUR, DRCRK: l.DRCRK, ACTIV: l.ACTIV }, x = db.select('GLPCT', k, { limit: 1 })[0]; if (x) db.update('GLPCT', { ...k, ROBJNR: x.ROBJNR, COBJNR: x.COBJNR }, { ['TSL' + p]: r2(x['TSL' + p] - l.TSL), ['HSL' + p]: r2(x['HSL' + p] - l.HSL), ['KSL' + p]: r2(x['KSL' + p] - l.KSL) }); }
    db.delete('GLPCA', ref);
  }
}

// Bills for goods: their receipts are archived, so the line on the clearing account was cleared with them by the monthly run on the 28th.
function receiptsGone(db, eve, bukrs, r) {
  const free = (n, y) => { while (db.count('BKPF', { BUKRS: bukrs, BELNR: pad(n, 10), GJAHR: y })) n--; return pad(n, 10); }; // a number nobody else has
  const runs = new Map(), level = +(db.one('NRIV', { OBJECT: 'RF_BELEG', SUBOBJECT: bukrs, NRRANGENR: '01', TOYEAR: '2024' })?.NRLEVEL || 100009000);
  for (const l of db.query(`SELECT i.* FROM "BSIS" i JOIN "BKPF" k ON k."MANDT"=i."MANDT" AND k."BUKRS"=i."BUKRS" AND k."BELNR"=i."BELNR" AND k."GJAHR"=i."GJAHR" WHERE i."MANDT"=? AND i."BUKRS"=? AND i."HKONT"=? AND i."BUDAT"<=? AND k."AWTYP"='RMRP' ORDER BY i."BUDAT" DESC`, db.mandt, bukrs, ACC.grir, eve)) {
    const run = l.BUDAT.slice(0, 6) + '28', day = l.BUDAT <= run ? run : eve, f = fiscal(day), nr = runs.get(day) || runs.set(day, free(level - 40 - runs.size * r.int(900, 1000), f.gjahr)).get(day), { MANDT, ...row } = l, id = hit(l, { HKONT: l.HKONT, AUGDT: l.AUGDT, AUGBL: l.AUGBL, ZUONR: l.ZUONR, BUZEI: l.BUZEI }), done = { AUGDT: day, AUGBL: nr };
    db.delete('BSIS', id); db.insert('BSAS', { ...row, ...done, AUGGJ: f.gjahr }); db.update('BSEG', hit(l, { BUZEI: l.BUZEI }), { ...done, AUGCP: day, AUGGJ: f.gjahr });
  }
}

// Tax lines up to October were in a tax return already
function reported(db, eve) { const month = eve.slice(0, 6) + '01', day = eve.slice(0, 6) + '19'; for (const k of db.select('BKPF', { BUDAT: { op: '<', v: month } }, { fields: ['BUKRS', 'BELNR', 'GJAHR'] })) db.update('BSET', k, { STMDT: day, STMTI: '043000' }); }

// ---------- Open invoices to customers ----------
// They were entered against the helper account for old items. In truth they came from billing, each on its own day: revenue, tax, a billing number, the person at the desk.
function ownDates(sys, c, eve, r, ctx) {
  const outside = -sum([800000, 800100, 888000], a => share('1000', a)), DISCOUNT = share('1000', 888000) / outside, TRADING = -share('1000', 800100) / (outside + share('1000', 888000));
  const { db } = sys, U = sys.users, renamed = new Map(), who = (list, fall) => r.pick(list?.length ? list : fall), clock = () => pad(r.int(9, 18), 2) + pad(r.int(0, 59), 2) + pad(r.int(0, 59), 2);
  const list = db.query(`SELECT k.*, d."KUNNR" nr, d."HKONT" rec, d."SHKZG" side, k."XBLNR" x FROM "BKPF" k JOIN "BSID" d ON d."MANDT"=k."MANDT" AND d."BUKRS"=k."BUKRS" AND d."BELNR"=k."BELNR" AND d."GJAHR"=k."GJAHR" WHERE k."MANDT"=? AND k."BUDAT"<=? AND k."BUKRS" IN ('1000','2000') AND k."BLART" IN ('DR','DG') AND EXISTS (SELECT 1 FROM "BSEG" h WHERE h."MANDT"=k."MANDT" AND h."BUKRS"=k."BUKRS" AND h."BELNR"=k."BELNR" AND h."GJAHR"=k."GJAHR" AND h."HKONT"=?) ORDER BY k."BUDAT" DESC, k."BUKRS", k."BELNR" DESC`, db.mandt, eve, ACC.openingStock);
  let bill = +(db.one('NRIV', { OBJECT: 'RV_BELEG', NRRANGENR: '19' })?.NRLEVEL || 90256000), day = eve;
  for (const h of list) {
    const id = hit(h), invoice = h.BLART === 'DR', [own, other] = db.select('BSEG', id, { order: 'BUZEI' }); if (db.count('BSEG', id) !== 2 || other.HKONT !== ACC.openingStock) continue;
    const cust = db.one('KNA1', { KUNNR: h.nr }) || {}, home = db.one('KNA1', { KUNNR: 'C1000' })?.REGIO || '13', abroad = h.rec === T.foreign, code = abroad ? 'A0' : cust.REGIO === home ? 'A1' : 'A3', rate = +h.KURSF || 1, net = abroad ? other.WRBTR : r2(other.WRBTR / 1.18), tax = abroad ? [] : taxLines(ctx, h.BUKRS, code, net, h.BUDAT);
    const base = r2(other.WRBTR - sum(tax, t => t.hwste)), revenue = h.rec === T.group ? T.groupSales : abroad ? T.export : !invoice ? T.discount : r.chance(TRADING) && db.count('SKB1', { BUKRS: h.BUKRS, SAKNR: T.trading }) ? T.trading : ACC.revenue, off = [ACC.revenue, T.trading].includes(revenue) ? r2(base * DISCOUNT) : 0, dayAgo = Math.round((Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6)) - Date.UTC(+h.BUDAT.slice(0, 4), +h.BUDAT.slice(4, 6) - 1, +h.BUDAT.slice(6))) / 864e5);
    bill -= r.int(1, 6) + dayAgo * r.int(24, 34); day = h.BUDAT; const nr = invoice ? pad(bill, 10) : h.BELNR, key = { ...id, BELNR: nr }, on = invoice ? h.BUDAT : addDays(h.BUDAT, r.int(0, 2)), entered = on > eve ? eve : on;
    const head = { ...h, BELNR: nr, CPUDT: entered, CPUTM: clock(), USNAM: invoice ? who(U.by?.billing || U.billing, [U.batch]) : who(U.by?.ar || U.ar, [U.batch]), ...(invoice ? { BLART: 'RV', TCODE: 'VF04', GLVOR: 'SD00', AWTYP: 'VBRK', AWKEY: nr, XBLNR: nr } : { AWKEY: nr + h.BUKRS + h.GJAHR }) }; for (const k of ['nr', 'rec', 'side', 'x']) delete head[k];
    const lines = [[revenue, r2(base + off), 'ERL'], ...(off ? [[T.discount, off, 'ERL', null, true]] : []), ...tax.map(t => [t.hkont, t.hwste, t.ktosl, t])].map(([hkont, w, ktosl, t, back], i) => ({ ...other, ...(back && { SHKZG: other.SHKZG === 'S' ? 'H' : 'S' }), BELNR: nr, BUZEI: pad(i + 2, 3), HKONT: hkont, SAKNR: hkont, BSCHL: (other.SHKZG === 'S') !== !!back ? '40' : '50', WRBTR: w, DMBTR: r2(w * rate), PSWBT: w, MWSKZ: code, KTOSL: ktosl, GVTYP: t ? '' : 'X', XBILK: t ? 'X' : '', XAUTO: 'X', ZUONR: invoice ? nr : other.ZUONR, TXGRP: tax.length ? '001' : '', BUPLA: own.BUPLA, ...(t && { BUZID: 'T', MWART: 'A', HWBAS: r2(base * rate), FWBAS: base }) }));
    lines[0].DMBTR = r2(own.DMBTR - sum(lines.slice(1), l => l.SHKZG === lines[0].SHKZG ? l.DMBTR : -l.DMBTR)); const partner = { ...own, BELNR: nr, MWSKZ: code, ZUONR: invoice ? nr : own.ZUONR };
    const index = db.select('BSID', { ...id, KUNNR: h.nr })[0]; db.delete('BSID', { ...id, KUNNR: h.nr, BUZEI: index.BUZEI }); db.delete('BSIS', { ...id, HKONT: ACC.openingStock }); for (const t of ['BSEG', 'BKPF']) db.delete(t, id);
    const common = { CPUDT: entered, BLART: head.BLART, XBLNR: head.XBLNR, BUDAT: h.BUDAT, BLDAT: h.BLDAT, WAERS: h.WAERS, MONAT: h.MONAT };
    db.insert('BKPF', head); db.insert('BSEG', partner); db.insert('BSID', { ...index, ...common, BELNR: nr, MWSKZ: code, ZUONR: partner.ZUONR, BUPLA: own.BUPLA });
    for (const l of lines) { db.insert('BSEG', l); db.insert('BSIS', only(db, 'BSIS', { ...l, ...common })); }
    tax.forEach((t, i) => db.insert('BSET', { ...key, BUZEI: pad(i + 1, 3), MWSKZ: code, TXGRP: '001', BUPLA: own.BUPLA, HKONT: t.hkont, SHKZG: other.SHKZG, HWBAS: r2(base * rate), FWBAS: base, HWSTE: lines.at(i - tax.length).DMBTR, FWSTE: t.hwste, KTOSL: t.ktosl, KSCHL: t.kschl, KBETR: t.kbetr }));
    db.update('GLPCA', { AWTYP: 'BKPF', REFDOCNR: h.BELNR, AWORG: h.BUKRS + h.GJAHR }, { AWTYP: head.AWTYP, REFDOCNR: nr, AWORG: head.AWKEY.slice(10), CPUDT: entered, CPUTM: head.CPUTM, USNAM: head.USNAM, BLART: head.BLART });
    if (h.rec === T.group) for (const t of ['BKPF', 'BSIK', 'BSIS', 'BSAS']) if (db.table(t).byName.XBLNR) db.update(t, { BUKRS: '2000', XBLNR: h.XBLNR }, { XBLNR: nr }); // company 2000 has the same bill
    if (nr !== h.BELNR) renamed.set(h.BELNR + h.BUKRS, [h.BUKRS, h.BELNR, nr]);
  }
  // Notes about hidden problems may name these documents.
  if (renamed.size) for (const t of sys.truth || []) { const s = JSON.stringify(t); if (!/\b18\d{8}\b/.test(s)) continue; let n = s; for (const [b, old, nr] of renamed.values()) if (n.includes(old) && n.includes(b)) n = n.replaceAll(old, nr); if (n !== s) Object.assign(t, JSON.parse(n)); }
}

// ---------- The totals of one company ----------
// Collects monthly totals: first what is still there with its lines, then the archived entries. Months are numbered from the first one, 0.
export class Totals {
  constructor(db, bukrs, first, count) {
    Object.assign(this, { db, bukrs, first, count, g: new Map(), w: { K: new Map(), D: new Map() }, s: { K: new Map(), D: new Map() }, start: { K: new Map(), D: new Map() }, net: new Map(), co: new Map(), turnover: new Map() });
    for (const l of db.query(`SELECT l.*, k."MONAT" mo, k."AWTYP" aw, k."BLART" ty FROM "BSEG" l JOIN "BKPF" k ON k."MANDT"=l."MANDT" AND k."BUKRS"=l."BUKRS" AND k."BELNR"=l."BELNR" AND k."GJAHR"=l."GJAHR" WHERE l."MANDT"=? AND l."BUKRS"=? AND k."BSTAT" NOT IN ('D','S','V')`, db.mandt, bukrs)) {
      const i = (l.GJAHR - first) * 12 + +l.mo - 1, sg = l.SHKZG === 'S' ? 1 : -1, Q = PARTNER[l.KOART]; this.gl(i, l.HKONT, sg * l.DMBTR, l.PSWSL, sg * l.PSWBT); (this.kept ||= []).push({ ...l, i, v: sg * l.DMBTR });
      if (Q && l.UMSKZ) this.add(this.s[l.KOART], [l[Q.field], l.GJAHR, l.UMSKZ].join('|'), l.SHKZG === 'S' ? 'SOLLL' : 'HABNL', l.DMBTR); else if (Q) { const u = l.XUMSW ? (l.KOART === 'D' ? sg : -sg) * l.DMBTR : 0; this.partner(l.KOART, i, l[Q.field], l.SHKZG, l.DMBTR, u); const k = l.KOART + l[Q.field] + '|' + i; this.turnover.set(k, (this.turnover.get(k) || 0) + u); }
    } this.kept ||= [];
  }
  add(m, k, f, v) { let x = m.get(k); if (!x) m.set(k, x = {}); x[f] = (x[f] || 0) + v; }
  slot(i) { return [this.first + Math.floor(i / 12), pad(i % 12 + 1, 2)]; }
  gl(i, a, v, w = this.local ||= this.db.one('T001', { BUKRS: this.bukrs }).WAERS, t = v) { if (!v && !t) return; const [y, m] = this.slot(i), k = `${y}|${a}|${w}|${v > 0 || (!v && t > 0) ? 'S' : 'H'}`; this.add(this.g, k, 'HSL' + m, v); this.add(this.g, k, 'TSL' + m, t); this.net.set(i + a, (this.net.get(i + a) || 0) + v); }
  partner(k, i, nr, side, v, u = 0) { const [y, m] = this.slot(i), x = nr + '|' + y; this.add(this.w[k], x, `UM${m}${side}`, v); if (u) this.add(this.w[k], x, `UM${m}U`, u); }
  month(i, a) { return r2(this.net.get(i + a) || 0); } // what moved on an account in a month
  // One archived posting: [account, amount], debit plus. The last line takes the rest.
  book(i, ...lines) { let s = 0; lines.forEach((l, n) => { const v = n === lines.length - 1 ? r2(-s) : r2(l[1]); s = r2(s + v); this.gl(i, l[0], v); }); }
  // An archived invoice of a customer (D) or vendor (K) and its payment some months later. Invoices of the months before the first one are only an opening balance. Returns false if it was paid before the first month.
  trade(k, i, nr, a, gross, { w, rate = 1, wait = 1, via }) {
    const sg = k === 'D' ? 1 : -1, at = Math.min(this.count - 1, i + wait), t = r2(gross / rate); if (at < 0) return false;
    if (i < 0) this.start[k].set(nr, r2((this.start[k].get(nr) || 0) + sg * gross)); else { this.gl(i, a, sg * gross, w, sg * t); this.partner(k, i, nr, sg > 0 ? 'S' : 'H', gross, gross); }
    this.gl(at, a, -sg * gross, w, -sg * t); this.partner(k, at, nr, sg > 0 ? 'H' : 'S', gross); if (via) { this.gl(at, via, gross); this.gl(at, via, -gross); } this.gl(at, ACC.bank, sg * gross); return true;
  }
  cost(i, kstar, kostl, v) { if (v) { const [y, m] = this.slot(i); this.add(this.co, `${kostl}|${kstar}|${y}`, 'x' + m, v); } }
  // Writes everything. end: balances on the last day, per account or account|currency. Accounts of profit and loss begin at zero, all others with what is missing, and retained earnings take the rest.
  write(ctx, end, kokrs) {
    const { db, bukrs, first } = this, E = { ERDAT: ctx.date, USNAM: ctx.user }, ktopl = db.one('T001', { BUKRS: bukrs }).KTOPL, sum16 = (x, f) => sum(MONTHS, m => x[f + m] || 0), moved = new Map(); for (const [k, x] of this.g) { const [, a, w] = k.split('|'), z = moved.get(a + '|' + w) || [0, 0]; moved.set(a + '|' + w, [z[0] + sum16(x, 'HSL'), z[1] + sum16(x, 'TSL')]); }
    const pl = a => db.one('SKA1', { KTOPL: ktopl, SAKNR: a })?.GVTYP, opening = new Map(); let rest = 0;
    for (const k of new Set([...moved.keys(), ...end.keys()])) { const [a, w] = k.split('|'), z = moved.get(k) || [0, 0]; if (pl(a) || a === ACC.retained) continue; const e = end.get(k) || [0, 0], o = [r2(e[0] - z[0]), r2(e[1] - z[1])]; if (o[0] || o[1]) opening.set(k, o); rest = r2(rest + o[0]); } if (rest) opening.set(ACC.retained + '|' + this.local, [-rest, -rest]);
    db.delete('GLT0', { BUKRS: bukrs }); const YEAR = { RLDNR: '00', RRCTY: '0', RVERS: '001', RBUSA: '', RPMAX: '016', BUKRS: bukrs };
    for (const [k, [h, t]] of opening) { const [a, w] = k.split('|'), side = h < 0 || (!h && t < 0) ? 'H' : 'S'; Object.assign(this.g.get([first, a, w, side].join('|')) || this.g.set([first, a, w, side].join('|'), {}).get([first, a, w, side].join('|')), { HSLVT: h, TSLVT: t }); }
    for (const [k, x] of [...this.g].sort((a, b) => a[0] < b[0] ? -1 : 1)) { const [y, a, w, side] = k.split('|'); db.insert('GLT0', { ...YEAR, RYEAR: y, RACCT: a, RTCUR: w, DRCRK: side, ...Object.fromEntries(Object.entries(x).map(([f, v]) => [f, r2(v)])) }); }
    for (const [koart, Q] of Object.entries(PARTNER)) {
      db.delete(Q.totals, { BUKRS: bukrs }); db.delete(Q.special, { BUKRS: bukrs }); for (const [nr, v] of this.start[koart]) if (v) this.add(this.w[koart], nr + '|' + first, 'UMSAV', v);
      for (const [k, x] of [...this.w[koart]].sort((a, b) => a[0] < b[0] ? -1 : 1)) { const [nr, y] = k.split('|'); db.insert(Q.totals, { [Q.field]: nr, BUKRS: bukrs, GJAHR: y, ...E, ERDAT: `${y}0401`, ...Object.fromEntries(Object.entries(x).map(([f, v]) => [f, r2(v)])) }); }
      for (const [k, x] of this.s[koart]) { const [nr, y, u] = k.split('|'); db.insert(Q.special, { [Q.field]: nr, BUKRS: bukrs, GJAHR: y, SHBKZ: u, ...x }); }
    }
    for (const [k, x] of [...this.co].sort((a, b) => a[0] < b[0] ? -1 : 1)) { // the same costs in controlling, per cost centre
      const [kostl, kstar, y] = k.split('|'), key = { LEDNR: '00', VERSN: '000', PERBL: '016', OBJNR: 'KS' + kokrs + kostl, GJAHR: y, WRTTP: '04', KSTAR: kstar, VRGNG: 'COIN', BEKNZ: 'S', TWAER: this.local }, old = db.one('COSP', key), set = {}; for (const [f, v] of Object.entries(x)) for (const t of ['WTG', 'WOG', 'WKG']) set[t + '0' + f.slice(1)] = r2((old?.[t + '0' + f.slice(1)] || 0) + v); if (old) db.update('COSP', key, set); else db.insert('COSP', { ...key, ...set });
    }
    for (let y = first + 1; y <= +fiscal(ctx.date, db.one('T001', { BUKRS: bukrs }).PERIV).gjahr; y++) { carryForwardGl(ctx, bukrs, String(y)); carryForwardVendors(ctx, bukrs, String(y)); }
  }
}
// The balance of every balance sheet account, per currency.
export function closing(db, bukrs) { const out = new Map(); for (const g of db.select('GLT0', { BUKRS: bukrs })) { const k = g.RACCT + '|' + g.RTCUR, x = out.get(k) || [0, 0]; out.set(k, [r2(x[0] + sum(MONTHS, m => g['HSL' + m])), r2(x[1] + sum(MONTHS, m => g['TSL' + m]))]); } return out; }
// Spreads an amount over cost centres by weight. The last one takes the rest.
export function spread(v, list) { const all = sum(list, x => x[1]); let left = r2(v); return list.map(([k, w], i) => { const x = i === list.length - 1 ? left : r2(v * w / all); left = r2(left - x); return [k, x]; }).filter(x => x[1]); }

// The cost centre a bill for this account goes to, as often as in the year from April 2025
export function centreFor(db, b, a, r) { const list = Object.entries(RATIO[b].centres[+a] || {}).filter(([k]) => db.count('CSKS', { KOSTL: k, BUKRS: b })).map(([k, w]) => [k, w * 1000]); return list.length ? r.weighted(list) : undefined; }

// Who the company bought from in the past, with weights: suppliers of material [vendor, weight], and those who do work. Vendors with an entry in the list of hidden problems are left out.
export function suppliers(sys, b) {
  const m = sys.master, r = sys.rng.fork('suppliers' + b), marked = new Set(sys.truth.filter(t => /^(DUP_VENDOR|VENDOR_)/.test(t.kind)).flatMap(t => t.key.split('+'))), ok = v => v && !v.avoid && !v.oneTime && !marked.has(v.lifnr) && v.bukrs.includes(b) && (!v.from || v.from < '20220401'), code = new Map();
  for (const s of m.sources || []) if (s.werks[0] === b[0] && s.mwskz /* consignment has none */) code.set(s.lifnr, s.mwskz); const list = r.shuffle(m.vendors.filter(v => ok(v) && code.has(v.lifnr))).map((v, i) => [{ ...v, code: code.get(v.lifnr) || 'G1' }, 1 / (i + 4)]), work = m.vendors.filter(v => ok(v) && v.waers === 'INR' && v.group === 'ZSRV').map(v => ({ ...v, code: 'G1' }));
  return { goods: list, service: work.length ? work : list.map(x => x[0]).filter(v => v.waers === 'INR') };
}

// ---------- Companies 1000 and 2000, April 2022 to November 2024 ----------
function months(sys, b, eve, r, ctx, end, mate) {
  const { db } = sys, added = b === '1000' ? (sys.group?.plants || []).reduce((n, p) => n + p.weight, 0) * 29e6 * 12 / SIZE[1000].sales : 0, P = added ? { ...SIZE[b], ...Object.fromEntries(['sales', 'bank', 'credit', 'capital', 'dividend'].map(k => [k, Math.round(SIZE[b][k] * (1 + added))])) } : SIZE[b], /* the sixteen plants of the large company sold before as well: areas/group/plan.js, about 29 million rupees a month for weight 1 */ S = sys.master.sales, { gjahr: Y, monat: M } = fiscal(eve), n = (+Y - FIRST) * 12 + +M, t = new Totals(db, b, FIRST, n), exists = a => db.count('SKB1', { BUKRS: b, SAKNR: a }) > 0, up = i => (i % 12 + 12) % 12, of = a => share(b, a), kept = new Map(t.net), had = (i, a) => r2(kept.get(i + a) || 0);
  const size = (p, i) => p.sales / p.growth ** (+Y + 1 - FIRST - Math.floor(i / 12)) / 12 * SEASON[up(i)], noise = Array.from({ length: n + 4 }, () => 0.95 + r.next() * 0.1), sales = i => size(P, i) * noise[i + 4], inner = i => b === '1000' && S ? size(SIZE[2000], i) * -share('1000', 800300) * SIZE[1000].sales / SIZE[2000].sales * noise[i + 4] : 0, wobble = (v, by) => r2(v * (1 - by + r.next() * 2 * by));
  const rates = {}, rate = w => w === 'INR' ? 1 : rates[w] ||= exchangeRate(ctx, w, 'INR', eve), region = db.one('KNA1', { KUNNR: 'C1000' })?.REGIO || '13', gst = (i, list, zone, tax, sg) => { const h = r2(tax / 2); if (zone === 'S') { t.gl(i, list[0], sg * h); t.gl(i, list[1], sg * r2(tax - h)); } else if (tax) t.gl(i, list[2], sg * tax); };
  // How many month ends a bill stays open. The bills of the last months that were not paid on 30 November are still there with their documents, so an archived one was paid until then.
  const paidIn = (i, list) => Math.min(n - 1 - i, r.weighted(list)), IN = [[1, 20], [2, 45], [3, 30], [4, 5]], GROUP = [[2, 45], [3, 55]], OUT = [[0, 35], [1, 45], [2, 20]];

  // Sales: every customer buys by his share. What is still open is in the books already, only the rest was archived.
  const buyers = (S?.customers || []).filter(x => x.bukrs === b && x.share > 0 && !x.cpd), twin = inner(0) && db.one('KNB1', { KUNNR: 'C2000', BUKRS: '1000' }), outside = b === '1000' ? 1 + share(b, 800300) : 1, part = a => exists(acc(a)) ? of(a) / outside : 0;
  for (let i = -4; i < n; i++) {
    const own = twin ? r2(Math.max(0, inner(i) + had(i, T.groupSales))) : 0, open = -sum([ACC.revenue, T.trading, T.export, T.discount], a => had(i, a)), rest = Math.max(0, sales(i) - (twin ? inner(i) : 0) - open), day = i < 0 ? '20220401' : addDays(`${FIRST + Math.floor(i / 12)}0401`, up(i) * 30), sell = (nr, a, net, w, zone, account, list = IN) => {
      const x = r2(net), gross = r2(zone === 'X' ? net : net * 1.18), late = paidIn(i, list); if (!t.trade('D', i, nr, a, gross, { w, rate: rate(w), wait: late })) return; if (nr === 'C2000') mate.push([i, gross, x, late]); if (i < 0) return; gst(i, T.gstOut, zone, r2(gross - x), -1);
      if (account) return t.gl(i, account, -x); const off = r2(x * part(888000)), s = r2(-x * part(800100)), k = r2(-x * part(804000)); t.gl(i, T.discount, off); t.gl(i, T.trading, -s); t.gl(i, T.contracts, -k); t.gl(i, ACC.revenue, -r2(x + off - s - k)); };
    const now = buyers.filter(x => !x.from || x.from <= day).map(x => [x, x.share * (0.6 + r.next() * 0.8)]), weight = sum(now, x => x[1]); for (const [x, w] of now) { const net = rest * w / weight; if (net < 500) continue; const far = x.waers !== 'INR'; sell(x.head || x.kunnr, far ? T.foreign : ACC.customer, net, x.waers, far ? 'X' : x.regio === region ? 'S' : 'I', far && T.export); }
    if (own > 1000) sell('C2000', twin.AKONT, own, 'INR', 'S', T.groupSales, GROUP); if (!buyers.length && i >= 0) t.book(i, [ACC.bank, rest], [ACC.revenue]);
  }
  const income = i => i < 0 ? sales(i) : -r2(sum([ACC.revenue, T.trading, T.contracts, T.export, T.groupSales, T.discount], a => t.month(i, a)));

  // Costs go to the cost centres that carry them today. A part stands on orders and not on cost centres.
  const centres = db.select('CSKS', { KOKRS, BUKRS: b }, { fields: ['KOSTL'] }).map(k => k.KOSTL), where = a => Object.entries(RATIO[b].centres[+a] || {}).filter(([k]) => centres.includes(k));
  const isCost = a => (isCost[a] ??= db.count('CSKB', { KOKRS, KSTAR: a, KATYP: '01' })) > 0, at = new Map(); for (const l of t.kept) if (l.KOSTL) at.set(l.i + l.HKONT + l.KOSTL, (at.get(l.i + l.HKONT + l.KOSTL) || 0) + l.v);
  // A cost centre with little in the documents that are left gets more of the rest
  const expense = (i, a, v) => { t.gl(i, a, v); if (!isCost(a)) return; const list = where(a), part = sum(list, x => x[1]), all = v + had(i, a), lack = list.map(([k, w]) => [k, Math.max(0, all * w - (at.get(i + a + k) || 0))]), miss = sum(lack, x => x[1]); if (miss > 0) for (const [k, w] of lack) t.cost(i, a, k, r2(v * part * w / miss)); };
  // Wages: the payroll of November 2024 a little smaller, and the bonus in October. What is withheld is paid in the next month.
  const pay = t.kept.filter(l => l.aw === 'HRPAY' && l.i === n - 1);
  for (let i = -1; i < n - (pay.length ? 1 : 0); i++) {
    const f = 1.07 ** -((n - 1 - i) / 12); if (!pay.length) { if (i >= 0) { const v = r2(sales(i) * (b === '1000' ? 0.23 : 0.07)); expense(i, acc(430000), v); t.gl(i, ACC.bank, -v); } continue; }
    let s = 0; const owed = []; for (const l of pay) { const v = r2(l.v * f); if (l.GVTYP) { if (i >= 0) { t.gl(i, l.HKONT, v); if (isCost(l.HKONT)) t.cost(i, l.HKONT, l.KOSTL, v); } s = r2(s + v); } else owed.push([l.HKONT, v]); }
    owed.sort((x, y) => x[1] - y[1]); owed[0][1] = r2(owed[0][1] - s - sum(owed, x => x[1])); // net pay takes the rounding
    for (const [a, v] of owed) { const at = a === owed[0][0] ? i : i + 1; if (i >= 0) t.gl(i, a, v); if (at >= 0) { t.gl(at, a, -v); t.gl(at, ACC.bank, v); } }
    if (up(i) === 6 && exists(T.bonus)) { const v = r2(12 * size(P, i) / SEASON[6] * of(T.bonus) - had(i, T.bonus)); if (v > 0) { expense(i, T.bonus, v); t.gl(i, ACC.bank, -v); } }
  }

  // Depreciation and purchases of assets in the two years whose documents are gone
  const runs = t.kept.filter(l => l.ty === 'AF'), by = new Map(); for (const l of runs) by.set(l.HKONT + '|' + l.KOSTL, (by.get(l.HKONT + '|' + l.KOSTL) || 0) + l.v / +M);
  for (let i = 0; i < n - +M; i++) { const f = i < 12 ? 0.9 : 0.95; let s = 0; const list = [...by]; list.forEach(([k, v], j) => { const [a, kostl] = k.split('|'), x = j === list.length - 1 ? -s : r2(v * f); s = r2(s + x); t.gl(i, a, x); if (kostl && isCost(a)) t.cost(i, a, kostl, x); }); }
  for (const x of db.query(`SELECT a."AKTIV" d, z."KTANSW" k, SUM(v."KANSW") v FROM "ANLA" a JOIN "T095" z ON z."MANDT"=a."MANDT" AND z."KTOPL"='RPCA' AND z."KTOGR"=a."KTOGR" AND z."AFABE"='01' JOIN "ANLC" v ON v."MANDT"=a."MANDT" AND v."BUKRS"=a."BUKRS" AND v."ANLN1"=a."ANLN1" AND v."ANLN2"=a."ANLN2" AND v."AFABE"='01' AND v."GJAHR"=? WHERE a."MANDT"=? AND a."BUKRS"=? AND a."AKTIV">=? AND a."AKTIV"<? GROUP BY 1,2 ORDER BY 1,2`, Y, db.mandt, b, `${FIRST}0401`, `${Y}0401`)) { const f = fiscal(x.d), i = (+f.gjahr - FIRST) * 12 + +f.monat - 1; if (x.v) t.book(i, [x.k, x.v], [ACC.bank]); }

  // Other costs, by vendor bill or straight from the bank. Tax is withheld from bills and paid over in the next month.
  const { goods, service: helper } = suppliers(sys, b);
  const bill = (i, v, a, net, withheld = 0) => { const far = v.waers !== 'INR', tax = far ? 0 : r2(net * 0.18), gross = r2(net + tax - withheld); if (gross < 1) return 0; if (!t.trade('K', i, v.lifnr, a, gross, { w: v.waers, rate: rate(v.waers), wait: paidIn(i, OUT), via: T.outgoing })) return 0; if (i >= 0) gst(i, T.gstIn, v.code[0] === 'I' ? 'I' : 'S', tax, 1); return net; };
  for (let i = -2; i < n; i++) { let tds = 0; for (const [a0, big, small, how] of COSTS) {
    const a = acc(a0), quota = b === '1000' ? big : small; if (!exists(a) || !quota) continue; const v = r2(wobble(sales(i) * quota, 0.15) - had(i, a)); if (v / quota < 1000) continue; if (how === 'B' || !helper.length) { if (i >= 0) { expense(i, a, v); t.gl(i, ACC.bank, -v); } continue; }
    const m = Math.min(3, 1 + Math.floor(v / 200000)); for (const [x, w] of spread(v, Array.from({ length: m }, () => [r.pick(helper), 1]))) { const hold = i >= n - 1 || i < -1 ? 0 : r2(w * 0.02); if (bill(i, x, ACC.vendor, w, hold)) { tds = r2(tds + hold); if (i >= 0) { expense(i, a, w); if (hold) t.gl(i, ACC.tds, -hold); } } } }
    if (tds) { t.gl(i + 1, ACC.tds, tds); t.gl(i + 1, ACC.bank, -tds); } }

  // Material: what is used follows sales, what is bought follows use. A stock grew slowly to what is there today and went up and down on the way, the last months come closer to the last day.
  const range = { [ACC.rawStock]: 0.14, [ACC.finishedStock]: 0.12, [T.semi]: 0.12, [T.wip]: 0.4 }, levels = new Map(), last = a => end.get(a + '|INR')?.[0] || 0, level = (a, i) => { if (!levels.has(a)) levels.set(a, Array.from({ length: n + 3 }, (_, j) => r2(last(a) * (1 - 0.05 * (n + 1 - j) / 12) * (j === n + 2 ? 1 : 1 + (r.next() * 2 - 1) * (range[a] || 0.05))))); if (levels.get(a)[n + 2] !== last(a)) levels.get(a)[n + 2] = last(a); return levels.get(a)[i + 3]; };
  const more = (a, i) => r2(level(a, i) - level(a, i - 1) - had(i, a)), own = b === '1000', left = l => !!l.EBELN && l.HKONT === ACC.grir, waiting = r2(sum(t.kept.filter(left), l => l.v)); // goods received that have no bill on the last day
  const received = Array.from({ length: n }, (_, i) => i === n - 1 ? waiting : r2(waiting * (0.75 + r.next() * 0.4))), before = r2(waiting * 0.9);
  for (let i = -2; i < n; i++) {
    const s = income(i), buy = [], take = (stock, use, v) => { v = Math.max(0, v); if (i >= 0) { const w = r2(v - had(i, use)); if (w > 0) { if (use === ACC.spareUse) expense(i, use, w); else { t.gl(i, use, w); if (isCost(use)) for (const [k, x] of where(use)) t.cost(i, use, k, r2(w * x)); } t.gl(i, stock, -w); v = w; } else v = 0; } buy.push([stock, r2(v + (i >= 0 ? more(stock, i) : 0))]); };
    if (own) take(ACC.rawStock, ACC.rawUse, wobble(s * of(ACC.rawUse), 0.08)); take(ACC.spareStock, ACC.spareUse, wobble(s * of(ACC.spareUse), 0.1)); take(ACC.packStock, ACC.packUse, wobble(s * of(ACC.packUse), 0.1));
    if (!own) take(ACC.finishedStock, T.cogs, wobble(s * of(T.cogs), 0.03)); else if (exists(T.trade)) take(T.trade, T.cogsTrade, wobble(-t.month(Math.max(0, i), T.trading) * of(T.cogsTrade) / -of(T.trading), 0.04));
    if (own && i >= 0) { // the factory: parts are made and used, pumps are made and sold, orders are open at the end of the month
      const sold = r2(wobble((s + t.month(i, T.trading)) * of(T.cogs) / (1 + of(T.trading)), 0.03) - had(i, T.cogs)), used = r2(wobble(s * of(T.semiUse), 0.08) - had(i, T.semiUse)); t.book(i, [T.cogs, sold], [ACC.finishedStock]); t.book(i, [ACC.finishedStock, sold + more(ACC.finishedStock, i)], [T.output]);
      if (exists(T.semi)) { t.book(i, [T.semi, used + more(T.semi, i)], [T.output]); t.book(i, [T.semiUse, used], [T.semi]); } if (last(T.wip)) t.book(i, [T.wip, more(T.wip, i)], [T.wipChange]); if (exists(T.orderPrice)) t.book(i, [T.orderPrice, wobble(s * of(T.orderPrice), 0.4) - had(i, T.orderPrice)], [T.output]);
    }
    if (!own) { const from = mate.filter(x => x[0] === i), v = r2(sum(from, x => x[2])); if (v) { const ic = S.vendor || 'IC1000', a = db.one('LFB1', { LIFNR: ic, BUKRS: b })?.AKONT || ACC.vendor; for (const [, gross, net, late] of from) if (t.trade('K', i, ic, a, gross, { w: 'INR', wait: late, via: T.outgoing }) && i >= 0) { gst(i, T.gstIn, 'S', r2(gross - net), 1); t.gl(i, ACC.finishedStock, net); } const x = buy.find(x => x[0] === ACC.finishedStock); x[1] = r2(x[1] - v); } }
    // Goods come first on the clearing account, their bill follows. Bills that are still open have taken their part from it already.
    const total = r2(sum(buy, x => x[1])), kept = i >= 0 ? r2(sum(t.kept.filter(l => l.i === i && l.HKONT === ACC.grir), l => l.v)) : 0, need = r2(total - kept + (i >= 0 ? received[i] - (i ? received[i - 1] : before) : 0)); let billed = 0;
    const turn = goods.map(([v, w]) => [v, w * (0.5 + r.next())]), all = sum(turn, x => x[1]); if (goods.length) for (const [v, w] of turn) { const x = r2(Math.max(0, need) * w / all); if (x > 1000) { const y = bill(i, v, v.waers === 'INR' ? ACC.vendor : ACC.vendorImport, x); billed = r2(billed + y); if (y && i >= 0) t.gl(i, ACC.grir, x); } } else if (i >= 0) { billed = r2(Math.max(0, need)); t.book(i, [ACC.grir, billed], [ACC.bank]); }
    if (i >= 0) { const got = total, main = own ? ACC.rawStock : ACC.finishedStock; let rest = got; for (const [a, x] of buy) if (a !== main) { t.gl(i, a, x); rest = r2(rest - x); } t.gl(i, main, rest); t.gl(i, ACC.grir, -got); }
  }

  // At the end of each month goods without a bill were shown as a debt of their own, on the next day this was taken back. The run for the last month comes in December.
  if (exists(T.received)) for (let i = 0; i < n; i++) { const v = r2((i < n - 1 ? received[i] : 0) - (i ? received[i - 1] : before)); t.book(i, [T.received, v], [T.adjust]); }
  // GST of one month is settled in the next: output less input goes to the state, a surplus comes back.
  let owe; const six = [...T.gstIn, ...T.gstOut], accrued = six.map(a => t.month(0, a)); for (let i = 0; i < n; i++) { const mine = i === 0 ? accrued : six.map(a => owe[a]), next = Object.fromEntries(six.map(a => [a, t.month(i, a)])); six.forEach((a, k) => t.gl(i, a, -r2(mine[k]))); t.gl(i, ACC.bank, r2(sum(mine, x => x))); owe = next; }
  // Tax on profit: advance payments in June, September, December and March, the provision in March, settled in October of the next year. A dividend in September.
  const PL = new Set(db.query(`SELECT "SAKNR" a FROM "SKA1" WHERE "KTOPL"=? AND "GVTYP"<>''`, db.one('T001', { BUKRS: b }).KTOPL).map(x => x.a)), result = {}; for (const [k, v] of t.net) if (PL.has(k.slice(-10))) { const y = FIRST + Math.floor(+k.slice(0, -10) / 12); result[y] = (result[y] || 0) - v; }
  const profit = y => y < FIRST ? profit(FIRST) / P.growth : y === +Y ? result[y] / +M * 12 - 0.019 * P.sales / P.growth : result[y] - 0.019 * P.sales / P.growth ** (+Y + 1 - y), taxOf = y => r2(Math.max(0, Math.round(profit(y) * 0.2517 / 1000) * 1000)); for (let i = 0; i < n; i++) { const y = FIRST + Math.floor(i / 12), part = { 2: 0.15, 5: 0.3, 8: 0.3, 11: 0.25 }[up(i)]; if (part) t.book(i, [T.taxPaid, taxOf(y) * part], [ACC.bank]); if (up(i) === 11) t.book(i, [T.tax, taxOf(y)], [T.taxOwed]); if (up(i) === 6) t.book(i, [T.taxOwed, taxOf(y - 1)], [T.taxPaid]); if (up(i) === 5) t.book(i, [ACC.retained, P.dividend * (0.9 + 0.05 * (y - FIRST))], [ACC.bank]); }
  // The bank account stays about even: the cash credit account takes what is left and gives what is missing, worked out from the last month back to the first. The term loan is paid back with 5 % each quarter.
  // Growth needs money, so the bank gave three larger loans, just enough that the cash credit was about the same all the time.
  const bankAt = Array.from({ length: n + 1 }, (_, i) => i === n ? P.bank : r2(P.bank * (0.75 + r.next() * 0.5))), term = -(end.get(T.loan + '|INR')?.[0] || 0), cash = bankAt.slice(1).map((v, i) => t.month(i, ACC.bank) - v + bankAt[i]), taken = bankAt.slice(1).map((_, i) => t.month(i, T.loan)), DRAW = { 5: 0.35, 14: 0.35, 23: 0.3 };
  const money = more => { let owed = term, credit = P.credit, idle = 0; const out = []; for (let i = n - 1; i >= 0; i--) { const got = Math.round(more * (DRAW[i] || 0) / 1e5) * 1e5; owed = Math.max(0, r2(owed + taken[i] - got)); const back = i % 3 === 2 && i < n - 1 ? r2(owed / 0.95 * 0.05) : 0; owed = r2(owed + back); const interest = r2(owed * 0.0935 / 12), need = (credit + cash[i] - idle + got - back - interest) / (1 + 0.0985 / 12), then = Math.max(0, need); idle = then - need; out[i] = { got, back, interest, then, cost: r2(then * 0.0985 / 12), draw: r2(credit - then) }; credit = then; } return { out, first: credit - idle }; }; // what is not needed stays in the bank
  const base = money(0).first, slope = (money(1e8).first - base) / 1e8, loans = Math.max(0, (P.credit * 0.8 - base) / slope); money(loans).out.forEach((x, i) => { t.book(i, [ACC.bank, x.got], [T.loan]); t.book(i, [T.loan, x.back], [ACC.bank]); t.book(i, [T.interest, x.interest], [ACC.bank]); t.book(i, [T.interestCredit, x.cost], [ACC.bank]); t.book(i, [ACC.bank, x.draw], [T.credit]); });

  for (const [a, v] of [[ACC.bank, P.bank], [T.credit, -P.credit], [ACC.equity, -P.capital], [ACC.openingStock, 0], [ACC.grir, waiting], [T.taxOwed, 0], [T.taxPaid, r2(taxOf(+Y) * 0.45)], ...six.map(a => [a, r2(owe[a])])]) end.set(a + '|INR', [r2(v), r2(v)]); for (const k of [...end.keys()]) if (k.startsWith(ACC.openingStock)) end.delete(k);
  // Entries against the helper account that nobody claimed are balanced in their own month.
  for (let i = 0; i < n; i++) { const v = t.month(i, ACC.openingStock); if (v) t.book(i, [ACC.openingStock, -v], [ACC.retained]); }
  t.write(ctx, end, KOKRS);
}
