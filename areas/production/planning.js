// Material requirements planning (MD01, MDBT), forecast (MP38). Reads stock, orders, reservations, purchases and sales demand from the tables; writes planned orders (PLAF) and purchase requisitions (EBAN).
import { r3, pad, addDays, daysBetween, sum } from '../../core/util.js';
import { explode, kind, versions } from './structure.js';
import { followers } from '../../modules/mm-inventory.js';
import { capacity } from './shop.js';
import { individual } from './mto.js';

const HORIZON = 14, NEW = 24, BUYING = 6; // planning horizon in weeks; planned orders are written for starts within NEW days; BUYING: days from the requisition to the approved order
// A third of the safety stock may be used before a new order is proposed, otherwise every small change would bring one.
const PERIOD = { WB: 1, W2: 2, MB: 4, M2: 8, EX: 1 };
// Days of average need kept as safety stock (range of coverage profile, MARC-RWPRO). With a profile the fixed safety stock (EISBE) is not used.
export const COVER = { F07: 7, F10: 10, F14: 14, F21: 21, F28: 28 };

// What the plant plans to sell, per week: the planned independent requirements (PBED), one quantity per month.
export function forecasts(db, werks, date) {
  const month = date.slice(0, 6) + '01', out = new Map(); for (const r of db.query(`SELECT i."MATNR" m,e."PLNMG" q FROM "PBIM" i JOIN "PBED" e ON e."MANDT"=i."MANDT" AND e."BDZEI"=i."BDZEI" WHERE i."MANDT"='800' AND i."WERKS"=? AND i."VERVS"='X' AND e."PDATU"=?`, werks, month)) out.set(r.m, r.q * 7 / 30.4); return out;
}
// Open sales order items of the plant that are not delivered in full, by requested date.
export function openSales(db, werks) {
  return db.query(`SELECT p."MATNR" m,e."EDATU" d,e."WMENG" q,p."VBELN" v,p."POSNR" n,u."LFSTA" s FROM "VBUP" u CROSS JOIN "VBAP" p ON p."MANDT"=u."MANDT" AND p."VBELN"=u."VBELN" AND p."POSNR"=u."POSNR" CROSS JOIN "VBEP" e ON e."MANDT"=p."MANDT" AND e."VBELN"=p."VBELN" AND e."POSNR"=p."POSNR" WHERE u."MANDT"='800' AND u."LFSTA" IN ('A','B') AND p."WERKS"=? AND p."ABGRU"='' AND p."SOBKZ"='' AND e."WMENG">0 ORDER BY e."VBELN",e."POSNR",e."ETENR"`, werks)
    .map(x => x.s === 'B' ? { ...x, q: x.q - (db.query(`SELECT COALESCE(SUM("LFIMG"),0) q FROM "LIPS" WHERE "MANDT"='800' AND "VGBEL"=? AND "VGPOS"=?`, x.v, x.n)[0].q) } : x).filter(x => x.q > 0);
}
/* One planning run for the plant. Weekly buckets, level by level: need, less stock above the safety stock, less open orders and purchases; what is missing becomes a proposal with the lot size of the material.
   lists: also write the MRP list (MDKP, MDTB). In SAP only the last list of a material is kept, so the history asks for it at the end. */
export function plan(ctx, { werks = '1010', date = ctx.date, lists = false, weeks: WEEKS = HORIZON }) { // weeks: more than the usual horizon where parts come from abroad
  const { db } = ctx, q = (s, ...a) => db.query(s, ...a), old = addDays(date, -60), week = d => Math.max(0, Math.min(WEEKS, Math.floor(daysBetween(date, d) / 7))), day = w => addDays(date, w * 7);
  const mats = new Map(q(`SELECT c."MATNR" m,a."MTART" t,a."DISST" l,a."MEINS" u,c."DISPO" dispo,c."DISLS" ls,c."DZEIT" lead,c."PLIFZ" buy,c."WEBAZ" gr,c."EISBE" ss,c."BSTRF" rnd,c."BSTMI" min,c."BSTMA" max,c."RWPRO" rw,c."MMSTA" st,c."EKGRP" ek,c."SHZET" sz,c."BESKZ" bz FROM "MARC" c JOIN "MARA" a ON a."MANDT"=c."MANDT" AND a."MATNR"=c."MATNR" WHERE c."MANDT"='800' AND c."WERKS"=? AND c."DISMM"='PD' AND c."LVORM"='' ORDER BY a."DISST",1`, werks).map(x => [x.m, Object.assign(x, { gross: Array(WEEKS + 1).fill(0), due: Array(WEEKS + 1).fill(0), stock: 0, list: [] })]));
  const add = (m, w, n, f, x) => { const k = mats.get(m); if (!k) return; k[f][w] += n; if (lists) k.list.push(x); };
  for (const r of q(`SELECT "MATNR" m,SUM("LABST"+"INSME") s FROM "MARD" WHERE "MANDT"='800' AND "WERKS"=? GROUP BY 1`, werks)) if (mats.has(r.m)) mats.get(r.m).stock = r.s;
  for (const r of q(`SELECT "MATNR" m,"ETRMP" d,"PSMNG"-"WEMNG" n,"AUFNR" o FROM "AFPO" WHERE "MANDT"='800' AND "DNREL"='' AND "ELIKZ"='' AND "SOBKZ"='' AND "DWERK"=? AND "ETRMP">=?`, werks, old)) if (r.n > 0) add(r.m, week(r.d), r.n, 'due', { k: 'FE', d: r.d, n: r.n, o: r.o });
  for (const r of q(`SELECT p."MATNR" m,e."EINDT" d,(e."MENGE"-e."WEMNG")*p."UMREZ"/p."UMREN" n,p."EBELN" o,p."EBELP" i FROM "EKPO" p JOIN "EKET" e ON e."MANDT"=p."MANDT" AND e."EBELN"=p."EBELN" AND e."EBELP"=p."EBELP" WHERE p."MANDT"='800' AND p."WERKS"=? AND p."ELIKZ"='' AND p."LOEKZ"='' AND p."KNTTP"='' AND p."MATNR"<>'' AND e."EINDT">=?`, werks, addDays(date, -40))) if (r.n > 0) add(r.m, week(r.d), r.n, 'due', { k: 'BE', d: r.d, n: r.n, o: r.o, i: r.i });
  for (const r of q(`SELECT "MATNR" m,"LFDAT" d,"MENGE"-"BSMNG" n,"BANFN" o,"BNFPO" i FROM "EBAN" WHERE "MANDT"='800' AND "WERKS"=? AND "EBAKZ"='' AND "LOEKZ"='' AND "KNTTP"='' AND "MATNR"<>'' AND ("LFDAT">=? OR "ESTKZ"='B')`, werks, addDays(date, -40))) if (r.n > 0) add(r.m, week(r.d), r.n, 'due', { k: 'BA', d: r.d, n: r.n, o: r.o, i: r.i });
  for (const r of q(`SELECT "MATNR" m,"BDTER" d,"BDMNG"-"ENMNG" n,"AUFNR" o,"RSNUM" s,"RSPOS" i FROM "RESB" WHERE "MANDT"='800' AND "KZEAR"='' AND "XLOEK"='' AND "SCHGT"='' AND "SOBKZ"='' AND "SHKZG"='H' AND "WERKS"=? AND "BDTER">=?`, werks, old)) if (r.n > 0) add(r.m, week(r.d), r.n, 'gross', { k: 'AR', d: r.d, n: -r.n, o: r.s, i: r.i });
  const fc = forecasts(db, werks, date), orders = new Map(); for (const s of openSales(db, werks)) { if (!orders.has(s.m)) orders.set(s.m, Array(WEEKS + 1).fill(0)); orders.get(s.m)[week(s.d)] += s.q; if (lists) mats.get(s.m)?.list.push({ k: 'VC', d: s.d, n: -s.q, o: s.v, i: s.n }); }
  // What is made for one order is planned order by order. Its common parts are needed like all others.
  const single = individual(ctx, { werks, date, mats, BUYING, lists, add: (m, d, n) => { const k = mats.get(m); if (k) k.gross[week(d)] += n; } });
  // Sales orders eat up the forecast of their week. What is late comes on top.
  for (const [m, k] of mats) if (k.t === 'FERT') for (let w = 0; w <= WEEKS; w++) k.gross[w] += Math.max(fc.get(m) || 0, orders.get(m)?.[w] || 0);

  if (lists) for (const r of q(`SELECT i."MATNR" m,e."PDATU" d,e."PLNMG"-e."ENTMG" n,i."BDZEI" z FROM "PBIM" i JOIN "PBED" e ON e."MANDT"=i."MANDT" AND e."BDZEI"=i."BDZEI" WHERE i."MANDT"='800' AND i."WERKS"=? AND i."VERVS"='X' AND e."PDATU">=? ORDER BY 2`, werks, date.slice(0, 6) + '01')) { // orders of the same month use up the plan
    const k = mats.get(r.m), n = k && Math.max(0, r.n - sum(k.list.filter(x => x.k === 'VC' && x.d.slice(0, 6) === r.d.slice(0, 6)), x => -x.n)); if (n > 0) k.list.push({ k: 'PP', d: r.d < date ? date : r.d, n: -n, o: r.z.slice(2), i: 0 }); }
  const own = [], buy = []; let noBom = 0;
  for (const [m, k] of [...mats].sort((a, b) => a[1].l < b[1].l ? -1 : a[1].l > b[1].l ? 1 : 0)) {
    const make = k.bz === 'E', perWeek = sum(k.gross) / (WEEKS + 1), safety = COVER[k.rw] ? perWeek * COVER[k.rw] / 7 : k.ss, lead = make ? Math.ceil((k.lead + +k.sz) * 7 / 6) : k.buy + k.gr + BUYING, n = PERIOD[k.ls] || 1, whole = k.u === 'EA' || k.u === 'ST'; k.lead2 = lead; k.free = k.stock; if (!perWeek && !safety) continue; if (!make && k.st) { k.msg = '25'; continue; }
    if (make && !k.known) { k.known = explode(db, { matnr: m, werks, date, stlal: versions(db, m, werks)[0]?.STLAL || '01' }); if (!k.known) { noBom++; k.msg = '52'; continue; } }
    const near = Math.min(WEEKS, week(addDays(date, lead)) + (make ? 3 : 1)); // what is on order already and comes too late is brought forward (message 10), not ordered twice
    let have = k.stock - safety; for (let w = 0; w <= WEEKS; w++) {
      have += k.due[w] - k.gross[w]; if (have >= -0.35 * safety - 1e-6 || w === WEEKS) continue; for (let j = w + 1; j <= near && have < 0; j++) { const x = Math.min(k.due[j], -have); if (x > 0) { k.due[j] -= x; have += x; k.pull = true; } } if (have >= -0.35 * safety - 1e-6) continue; let lot = -have; for (let i = 1; i < n && w + i <= WEEKS; i++) lot += Math.max(0, k.gross[w + i] - k.due[w + i]);
      lot = Math.max(lot, k.min || 0); const step = k.rnd || (whole ? 1 : 0.1); lot = r3(Math.ceil(lot / step - 1e-6) * step); have += lot; const end = day(w), start = addDays(end, -lead), from = start < date ? date : start, x = { m, k, start: from, end: addDays(from, make ? Math.ceil(k.lead * 7 / 6) : lead), late: start < date }; for (let rest = lot; rest > 1e-6; rest = r3(rest - (k.max || rest))) (make ? own : buy).push({ ...x, lot: k.max ? Math.min(rest, k.max) : rest }); // a large need is cut at the maximum lot size
      if (make) for (const p of k.known.parts) if (!p.bulk && p.menge > 0) { const c = mats.get(p.matnr); if (c) c.gross[week(from)] += p.menge * lot; }
    }
  }
  // Planned orders: a proposal that still fits stays, others are changed, added or deleted.
  const have = new Map(); for (const r of q(`SELECT "PLNUM" p,"MATNR" m,"GSMNG" n,"PSTTR" s,"PEDTR" e FROM "PLAF" WHERE "MANDT"='800' AND "PLWRK"=? AND "SOBKZ"='' ORDER BY 2,4,1`, werks)) { if (!have.has(r.m)) have.set(r.m, []); have.get(r.m).push(r); }
  let made = 0, changed = 0, gone = 0; for (const x of own) { if (daysBetween(date, x.start) > NEW) continue; const o = have.get(x.m)?.shift(); x.no = o?.p;
    if (o) { if (o.n !== x.lot || Math.abs(daysBetween(o.s, x.start)) > 2) { db.update('PLAF', { PLNUM: o.p }, { GSMNG: x.lot, ERFMG: x.lot, PSTTR: x.start, PEDTR: x.end, TERST: x.start, TERED: x.end, PALTR: o.e }); changed++; } continue; }
    x.no = ctx.number('PLAF', '01'); const v = versions(db, x.m, werks)[0]; made++;
    db.insert('PLAF', { PLNUM: x.no, MATNR: x.m, PLWRK: werks, PWWRK: werks, PAART: 'LA', BESKZ: 'E', GSMNG: x.lot, PSTTR: x.start, PEDTR: x.end, PERTR: addDays(x.start, -5), TERST: x.start, TERED: x.end, DISPO: x.k.dispo, PLGRP: kind(db, x.m, werks).FEVOR, LGORT: kind(db, x.m, werks).LGPRO, STLAN: '1', STALT: v?.STLAL || '01', VERID: v?.VERID, PLNTY: v ? 'N' : '', PLNNR: v?.PLNNR, PLNAL: v?.ALNAL, OBART: '1', MEINS: x.k.u, UMREZ: 1, UMREN: 1, ERFMG: x.lot, ERFME: x.k.u, NUMVR: '01', PUSER: ctx.user }); }
  for (const l of have.values()) for (const o of l) { db.delete('PLAF', { PLNUM: o.p }); gone++; }
  // Bought material: a requisition as soon as the order has to go out
  const banfn = []; for (const x of buy) {
    if (daysBetween(date, x.start) > 11) continue; const k = x.k, nr = ctx.number('BANF', '01'), a = db.one('MARA', { MATNR: x.m }), v = db.one('MBEW', { MATNR: x.m, BWKEY: werks, BWTAR: '' }); x.no = nr; banfn.push(nr);
    db.insert('EBAN', { BANFN: nr, BNFPO: 10, BSART: 'NB', BSTYP: 'B', STATU: 'N', ESTKZ: 'B', EKGRP: k.ek, ERNAM: ctx.user, ERDAT: ctx.date, TXZ01: kind(db, x.m, werks).text, MATNR: x.m, EMATN: x.m, WERKS: werks, LGORT: '0001', MATKL: a.MATKL, MENGE: x.lot, MEINS: k.u, BADAT: ctx.date, LPEIN: '1', LFDAT: x.end, FRGDT: x.start, WEBAZ: k.gr, PREIS: v.VERPR, PEINH: v.PEINH || 1, WAERS: 'INR', PSTYP: '0', WEPOS: 'X', REPOS: 'X', DISPO: k.dispo, BANPR: '02', PLIFZ: k.buy });
  }
  if (lists) { mrpLists(ctx, werks, date, mats, own, buy, single.sections); capacity(ctx, werks, werks !== '1010'); } return { planned: made + single.planned, changed: changed + single.changed, deleted: gone + single.deleted, requisitions: [...banfn, ...single.requisitions], noBom };
}
/* The MRP list. Exception messages (MDTB-AUSSL): 03 new, start date in the past; 04 new, finish date in the past; 07 existing, finish date in the past; 10 bring forward; 20 cancel; 25 excess stock; 52 no BOM; 96 below safety stock. */
function mrpLists(ctx, werks, date, mats, own, buy, sections) {
  const { db } = ctx, by = new Map(); for (const x of [...own, ...buy]) { if (!by.has(x.m)) by.set(x.m, []); by.get(x.m).push(x); } const fresh = !db.count('MDKP', { DTART: 'MD', PLWRK: werks });
  if (!fresh) { for (const x of db.select('MDKP', { DTART: 'MD', PLWRK: werks }, { fields: ['DTNUM'] })) db.delete('MDTB', { DTNUM: x.DTNUM }); db.delete('MDKP', { DTART: 'MD', PLWRK: werks }); }
  for (const [m, k] of mats) {
    const nr = ctx.number('MDTB', '01'), rows = [{ k: 'WB', d: date, n: k.stock }, ...k.list, ...(by.get(m) || []).filter(x => x.no).map(x => ({ k: k.bz === 'E' ? 'PA' : 'BA', d: x.end, n: x.lot, o: x.no, late: x.late }))].filter((x, i, a) => a.findIndex(y => y.k === x.k && y.o === x.o && y.i === x.i) === i).sort((a, b) => a.k === 'WB' ? -1 : b.k === 'WB' ? 1 : a.d < b.d ? -1 : a.d > b.d ? 1 : 0); let have = 0; const msgs = new Set([k.msg, k.pull && '10'].filter(Boolean));
    rows.slice(0, 40).forEach((x, i) => { have = r3(have + x.n); const msg = x.late ? (x.d < date ? '04' : '03') : x.k === 'FE' && x.d < date ? '07' : x.k === 'BE' && x.d < date ? '07' : ''; if (msg) msgs.add(msg); db.insert('MDTB', { DTNUM: nr, DTPOS: i + 1, PLAKZ: x.k === 'WB' ? '' : 'B', DAT00: x.d, DAT01: x.d, DELKZ: x.k, PLUMI: x.n < 0 ? '-' : '+', MNG01: Math.abs(r3(x.n)), MNG02: Math.abs(have), DELNR: x.k === 'FE' ? '' : x.o, DEL12: x.o, DELPS: x.i || 0, AUSSL: msg, SORT1: x.k === 'WB' ? '0' : '1', WRK02: '' }); });
    // One section for each sales order item that the material is made or bought for (PLANR: order and item, KB: its stock)
    let pos = Math.min(40, rows.length); for (const [key, list] of sections) if (key.startsWith(m + '|')) { let own = 0; for (const x of list.toSorted((a, b) => a.k === 'KB' ? -1 : b.k === 'KB' ? 1 : a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) { own = r3(own + x.n); const msg = x.late ? (x.d < date ? '04' : '03') : ['FE', 'BE'].includes(x.k) && x.d < date ? '07' : ''; if (msg) msgs.add(msg); db.insert('MDTB', { DTNUM: nr, DTPOS: ++pos, PLAKZ: x.k === 'KB' ? '' : 'B', PLANR: key.slice(m.length + 1), DAT00: x.d, DAT01: x.d, DELKZ: x.k, PLUMI: x.n < 0 ? '-' : '+', MNG01: Math.abs(r3(x.n)), MNG02: Math.abs(own), DELNR: x.k === 'FE' ? '' : x.o || '', DEL12: x.o || '', DELPS: x.i || 0, AUFVR: key.slice(m.length + 1, m.length + 11), POSVR: key.slice(m.length + 11), AUSSL: msg, SORT1: x.k === 'KB' ? '0' : '1', WRK02: '' }); } }
    if (have < 0) msgs.add('96'); const l = [...msgs].slice(0, 8), a = kind(db, m, werks);
    db.insert('MDKP', { DTART: 'MD', MATNR: m, PLWRK: werks, PLSCN: 0, DTNUM: nr, DSDAT: date, MTART: k.t, MEINS: k.u, DISST: k.l, BESKZ: k.bz, DISMM: 'PD', DISVF: 'D', DISPO: k.dispo, EKGRP: k.ek, BEAZT: k.bz === 'E' ? k.lead : 0, MTWZT: k.bz === 'E' ? 0 : k.buy, WEBAZ: k.gr, DISLS: k.ls, LOSVF: a.DISLS === 'EX' ? 'S' : 'P', EISBE: k.ss, BSTMI: k.min, BSTRF: k.rnd, SUM01: k.stock, SUM02: r3(Math.max(0, have)), RWPRO: k.rw, ...Object.fromEntries(l.map((x, i) => ['AUSZ' + (i + 1), x])) });
  }
}
/* Forecast from past consumption: moving average (PRMOD G) of the last weeks. With sales orders in the system their quantities count, otherwise goods issues for sale (601, 602).
   While there are fewer than thirteen weeks of history, the first forecast fills the gap.
   When the last six weeks were better, the plan goes half of the way to them. */
export function forecast(ctx, { werks = '1010', date = ctx.date, since, transfers, least = {} }) { // transfers: what other plants order from this one counts as well. least: { material: quantity a month }, the planner corrects a lower value up to it
  const { db } = ctx, weeks = 13, from = addDays(date, -7 * weeks), known = Math.max(0, Math.min(1, daysBetween(since, date) / (7 * weeks))), start = from < since ? since : from, span = Math.max(1, daysBetween(start, date));
  const asked = from => db.query(`SELECT "MATNR" m,SUM("KWMENG") q FROM "VBAP" WHERE "MANDT"='800' AND "ERDAT">=? AND "ERDAT"<? AND "WERKS"=? AND "ABGRU"='' GROUP BY 1`, from, date, werks).concat(transfers ? db.query(`SELECT p."MATNR" m,SUM(p."MENGE") q FROM "EKKO" k JOIN "EKPO" p ON p."MANDT"=k."MANDT" AND p."EBELN"=k."EBELN" WHERE k."MANDT"='800' AND k."RESWK"=? AND k."BEDAT">=? AND k."BEDAT"<? AND p."LOEKZ"='' GROUP BY 1`, werks, from, date) : []), total = l => { const m = new Map(); for (const x of l) m.set(x.m, (m.get(x.m) || 0) + x.q); return m; }, sales = asked(start), late = known === 1 ? addDays(date, -42) : start, recent = new Map([...total(asked(late))].map(([m, q]) => [m, q / Math.max(1, daysBetween(late, date)) * 30.4])), used = total(sales.length ? sales : db.query(`SELECT "MATNR" m,SUM(CASE WHEN "SHKZG"='H' THEN "MENGE" ELSE -"MENGE" END) q FROM "MSEG" WHERE "MANDT"='800' AND "WERKS"=? AND "SOBKZ"='' AND "BWART" IN ('601','602') AND "BUDAT_MKPF">=? AND "MATNR" IN (SELECT "MATNR" FROM "MAPR" WHERE "WERKS"=?) GROUP BY 1`, werks, start, werks));
  const next = Array.from({ length: 4 }, (_, i) => { let y = +date.slice(0, 4), m = +date.slice(4, 6) + i; if (m > 12) { m -= 12; y++; } return `${y}${pad(m, 2)}01`; }); let n = 0;
  for (const a of db.select('MAPR', { WERKS: werks }, { order: 'MATNR' })) {
    const p = db.one('PROP', { PNUM1: a.PNUM1 }), long = (used.get(a.MATNR) || 0) / span * 30.4, month = Math.max(long, (long + (recent.get(a.MATNR) || 0)) / 2), value = r3(Math.round((known * month + (1 - known) * p.GWER1) * 10) / 10);
    const final = Math.max(value, least[a.MATNR] || 0); for (const d of next) { const k = { PNUM2: p.PNUM2, ERTAG: d }; if (db.count('PROW', k)) db.update('PROW', k, { PRWRT: value, KOPRW: final }); else db.insert('PROW', { ...k, PRWRT: value, KOPRW: final, SAIIN: 1 }); }
    db.update('PROP', { PNUM1: a.PNUM1, HSNUM: p.HSNUM, VERSP: p.VERSP }, { GWERT: value, VMGWE: p.GWERT, PRDAT: date }); n++;
  }
  return { materials: n };
}
/* Demand management: the forecast of the next months becomes the planned independent requirement of the finished product (requirements type VSF, version 00). Goods issues to customers use it up (ENTMG). */
export function demandPlan(ctx, { werks = '1010', date = ctx.date }) {
  const { db } = ctx, month = date.slice(0, 6) + '01'; let n = 0;
  for (const r of db.query(`SELECT i."MATNR" m,w."ERTAG" d,w."KOPRW" q FROM "MAPR" i JOIN "PROP" p ON p."MANDT"=i."MANDT" AND p."PNUM1"=i."PNUM1" JOIN "PROW" w ON w."MANDT"=p."MANDT" AND w."PNUM2"=p."PNUM2" WHERE i."MANDT"='800' AND i."WERKS"=? AND w."ERTAG">=? ORDER BY 1,2`, werks, month)) {
    let i = db.one('PBIM', { MATNR: r.m, WERKS: werks, BEDAE: 'VSF', VERSB: '00' }); if (!i) db.insert('PBIM', i = { MATNR: r.m, WERKS: werks, BEDAE: 'VSF', VERSB: '00', PBDNR: '', BDZEI: ctx.number('PBIM', '01', { len: 12 }), VERVS: 'X', ZUVKZ: '1', DATLP: ctx.date, UHRLP: ctx.time });
    const k = { BDZEI: i.BDZEI, PDATU: r.d }, old = db.one('PBED', k), q = Math.round(r.q); if (old?.PLNMG === q) continue; n++;
    if (old) db.update('PBED', k, { PLNMG: q, ERFMG: q, FIXMG: q, LAEDA: ctx.date, AENAM: ctx.user }); else db.insert('PBED', { ...k, WDATU: r.d, MEINS: 'EA', ERFME: 'EA', UMREZ: 1, UMREN: 1, PLNMG: q, UPLMG: q, ERFMG: q, FIXMG: q, ENTLI: '3', ENTLU: '3', PERXX: r.d.slice(0, 6), AENAM: ctx.user, LAEDA: ctx.date });
  } return { changed: n };
}
followers.push((ctx, doc) => { for (const s of doc.segs) if (!s.SOBKZ && (s.BWART === '601' || s.BWART === '602')) { const { db } = ctx, i = db.select('PBIM', { MATNR: s.MATNR, WERKS: s.WERKS, VERVS: 'X' }, { fields: ['BDZEI'] })[0], k = i && { BDZEI: i.BDZEI, PDATU: doc.budat.slice(0, 6) + '01' }, e = i && db.select('PBED', k, { fields: ['PLNMG', 'ENTMG'] })[0]; if (e) db.update('PBED', k, { ENTMG: Math.max(0, Math.min(e.PLNMG, r3(e.ENTMG + (s.BWART === '601' ? s.MENGE : -s.MENGE)))) }); } });
// The nightly job on workdays, the same run in the foreground.
const MDBT = (ctx, p) => plan(ctx, p), MD01 = (ctx, p) => plan(ctx, p);
export default { MDBT, MD01, MD61: demandPlan, MP38: forecast };
