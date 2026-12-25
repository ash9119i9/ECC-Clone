// What orders, deliveries and invoices have in common: status rows, document flow, messages, stock needs and credit.
import { addDays, pad, r2, r3, weekday } from '../../core/util.js';

// Days on which nothing is loaded: Sundays and the holidays of the factory calendar
const CLOSED = new Set(['0126', '0501', '0815', '1002', '1225', '1020', '1021', '1108', '1109', '0314', '0303']);
export const open = (d, step = 1) => { while (!weekday(d) || CLOSED.has(d.slice(4))) d = addDays(d, step); return d; }; // the day itself, or the next (step 1) or last (step -1) working day

export const get = (db, t, w, ...fields) => db.select(t, w, { limit: 1, ...(fields.length && { fields }) })[0];
export const pos = n => pad(n, 6);
export const worst = list => { const s = new Set(list.filter(Boolean)); return !s.size ? '' : s.size === 1 ? [...s][0] : 'B'; }; // A not yet, B partly, C completely

/* Document flow: preceding item -> following item. stufe 00 the step itself, 01 one step further back (order -> invoice). */
export function flow(ctx, { v, pv, n, pn, to, from, q = 0, meins = '', vrkme, value = 0, waers = '', matnr = '', sign = '+', stufe = 0, bwart = '', mjahr = '', fktyp = '', fplnr = '', fpltr = '' }) {
  ctx.db.insert('VBFA', { VBELV: v, POSNV: pv, VBELN: n, POSNN: pn, VBTYP_N: to, VBTYP_V: from, RFMNG: r3(q), MEINS: meins, VRKME: vrkme || meins, RFWRT: r2(value), WAERS: waers, PLMIN: sign, ERDAT: ctx.date, ERZET: ctx.time, MATNR: matnr, STUFE: stufe, BWART: bwart, MJAHR: mjahr, FKTYP: fktyp, FPLNR: fplnr, FPLTR: fpltr });
}
export const following = (db, v, pv, ...to) => db.select('VBFA', { VBELV: v, ...(pv && { POSNV: pv }), VBTYP_N: to });
// The language of a printout: the condition record of the message for this customer decides (B001, NACH), and without one the language of the partner.
const languageOf = (db, kappl, kschl, parnr) => { const b = db.select('B001', { KAPPL: kappl, KSCHL: kschl, KNDNR: parnr }, { fields: ['KNUMH'], limit: 1 })[0]; return b && db.one('NACH', { KNUMH: b.KNUMH })?.SPRAS || get(db, 'KNA1', { KUNNR: parnr }, 'SPRAS')?.SPRAS || 'E'; };
export function message(ctx, kappl, objky, kschl, parnr, parvw, sent = true) {
  ctx.db.insert('NAST', { KAPPL: kappl, OBJKY: objky, KSCHL: kschl, SPRAS: languageOf(ctx.db, kappl, kschl, parnr), PARNR: parnr, PARVW: parvw, ERDAT: ctx.date, ERUHR: ctx.time, NACHA: '1', ANZAL: 1, VSZTP: '4', USNAM: ctx.user, LDEST: 'LP01', DIMME: 'X', NAUTO: 'X', OBJTYPE: { V1: 'BUS2032', V2: 'LIKP', V3: 'VBRK' }[kappl], VSTAT: sent ? '1' : '0', ...(sent && { DATVR: ctx.date, UHRVR: ctx.time }) });
}
export const changed = (ctx, cls, id, table, where, set) => ctx.updateLogged(cls, id, table, where, set);

// ---- Needs: what is promised to customers (o) and what lies in deliveries that have not left (d), in base units. The sums are read from the documents once and then kept in memory,
// because every new order asks for them. The table VBBE holds the same needs line by line for everybody else. A transaction that fails changes nothing, because its part is added only at the end.
const NEED = new WeakMap();
function needs(db) {
  let m = NEED.get(db); if (m) return m; NEED.set(db, m = new Map());
  for (const [f, sql] of [['o', `SELECT p."MATNR" m, p."WERKS" w, SUM(ROUND((SELECT COALESCE(SUM(e."BMENG"),0) FROM "VBEP" e WHERE e."MANDT"=p."MANDT" AND e."VBELN"=p."VBELN" AND e."POSNR"=p."POSNR")*p."UMVKZ"/p."UMVKN"-(SELECT COALESCE(SUM(l."LGMNG"),0) FROM "VBFA" f JOIN "LIPS" l ON l."MANDT"=f."MANDT" AND l."VBELN"=f."VBELN" AND l."POSNR"=f."POSNN" WHERE f."MANDT"=p."MANDT" AND f."VBELV"=p."VBELN" AND f."POSNV"=p."POSNR" AND f."VBTYP_N"='J'),3)) q
    FROM "VBUP" u JOIN "VBAP" p ON p."MANDT"=u."MANDT" AND p."VBELN"=u."VBELN" AND p."POSNR"=u."POSNR" JOIN "VBAK" k ON k."MANDT"=u."MANDT" AND k."VBELN"=u."VBELN" WHERE u."MANDT"='${db.mandt}' AND u."LFSTA" IN ('A','B') AND k."VBTYP" IN ('C','I') AND p."ABGRU"='' GROUP BY 1,2`],
  ['d', `SELECT l."MATNR" m, l."WERKS" w, SUM(l."LGMNG") q FROM "VBUP" u JOIN "LIPS" l ON l."MANDT"=u."MANDT" AND l."VBELN"=u."VBELN" AND l."POSNR"=u."POSNR" JOIN "LIKP" h ON h."MANDT"=l."MANDT" AND h."VBELN"=l."VBELN" WHERE u."MANDT"='${db.mandt}' AND u."WBSTA"='A' AND h."VBTYP"='J' GROUP BY 1,2`]]) for (const x of db.query(sql)) { const k = x.m + '|' + x.w; if (!m.has(k)) m.set(k, { o: 0, d: 0 }); m.get(k)[f] = r3(x.q); }
  return m;
}
// VBBE: the open schedule lines of an order, and the items of a delivery until the goods leave. Our materials have checking group 02, single records, so the daily totals in VBBS stay empty.
const LINE = ['POSNR', 'MATNR', 'WERKS', 'MEINS', 'UMVKZ', 'UMVKN', 'KWMENG', 'SOBKZ', 'KNTTP', 'KZVBR', 'KZBWS', 'CUOBJ'], owned = p => p.SOBKZ ? { SOBKZ: p.SOBKZ, KNTTP: p.KNTTP, KZVBR: p.KZVBR, KZBWS: p.KZBWS, CUOBJ: p.CUOBJ } : {}; // kept for this item only
export function requirements(ctx, k) {
  const { db } = ctx; if (!'CI'.includes(k.VBTYP)) return; db.delete('VBBE', { VBELN: k.VBELN }); const u = get(db, 'VBUK', { VBELN: k.VBELN }, 'LFSTK', 'CMGST'); if (u.CMGST === 'B' || !'AB'.includes(u.LFSTK || 'x')) return; // a credit block holds the requirement back
  const open = new Set(db.select('VBUP', { VBELN: k.VBELN }, { fields: ['POSNR', 'LFSTA'] }).filter(x => x.LFSTA === 'A' || x.LFSTA === 'B').map(x => x.POSNR)), kunnr = k.KUNNR || get(db, 'VBAK', { VBELN: k.VBELN }, 'KUNNR').KUNNR;
  for (const p of db.select('VBAP', { VBELN: k.VBELN, ABGRU: '', LFREL: 'X' }, { fields: LINE })) {
    if (!open.has(p.POSNR)) continue; const umv = p.UMVKZ / p.UMVKN, lines = db.select('VBEP', { VBELN: k.VBELN, POSNR: p.POSNR }, { order: 'ETENR', fields: ['ETENR', 'BMENG', 'MBDAT', 'BDART'] }); let sent = r3(following(db, k.VBELN, p.POSNR, 'J').reduce((s, f) => s + f.RFMNG, 0)), rest = r3(p.KWMENG * umv - lines.reduce((s, l) => s + r3(l.BMENG * umv), 0));
    for (const l of lines) { const q = r3(l.BMENG * umv), gone = Math.min(q, sent), ok = r3(q - gone); sent = r3(sent - gone); const omeng = r3(ok + Math.max(0, rest)); rest = 0; if (omeng > 0) db.insert('VBBE', { VBELN: k.VBELN, POSNR: p.POSNR, ETENR: l.ETENR, MATNR: p.MATNR, WERKS: p.WERKS, BERID: p.WERKS, MBDAT: l.MBDAT, VBTYP: k.VBTYP, BDART: l.BDART, OMENG: omeng, VMENG: ok, MEINS: p.MEINS, AWAHR: 100, AUART: k.AUART, KUNNR: kunnr, ...owned(p) }); }
  }
}
export function inDelivery(ctx, h, l) { if (l.LGMNG > 0) ctx.db.insert('VBBE', { VBELN: h.VBELN, POSNR: l.POSNR, ETENR: 0, MATNR: l.MATNR, WERKS: l.WERKS, BERID: l.WERKS, MBDAT: h.WADAT, LGORT: l.LGORT, VBTYP: 'J', BDART: 'TP', OMENG: l.LGMNG, VMENG: l.LGMNG, MEINS: l.MEINS, VBELE: l.VGBEL, POSNE: l.VGPOS, AWAHR: 100, KUNNR: h.KUNNR, ...owned(l) }); }
const EMPTY = { o: 0, d: 0 };
export function need(ctx, matnr, werks, field, q) { const k = matnr + '|' + werks, x = ctx.need.get(k) || { o: 0, d: 0 }; x[field] = r3(x[field] + q); ctx.need.set(k, x); }
export function promised(ctx, matnr, werks) { const k = matnr + '|' + werks, a = needs(ctx.db).get(k) || EMPTY, b = ctx.need.get(k) || EMPTY; return { o: r3(a.o + b.o), d: r3(a.d + b.d) }; }
// What lies ready for one order item, without the deliveries on their way out
export const inOwnStock = (db, matnr, werks, vbeln, posnr) => db.select('MSKA', { MATNR: matnr, WERKS: werks, SOBKZ: 'E', VBELN: vbeln, POSNR: posnr }, { fields: ['LGORT', 'KALAB'], order: 'KALAB DESC' }).filter(x => x.KALAB > 0).map(x => ({ LGORT: x.LGORT, LABST: x.KALAB }));
export const inStock = (db, matnr, werks) => db.select('MARD', { MATNR: matnr, WERKS: werks }, { fields: ['LGORT', 'LABST'], order: 'LABST DESC' }).filter(x => x.LABST > 0);
// Wraps a transaction of this area.
export const tx = fn => (ctx, p) => {
  const m = needs(ctx.db); ctx.need = new Map(); ctx.credit = new Map(); const result = fn(ctx, p);
  for (const [k, c] of ctx.credit) { const x = get(ctx.db, 'KNKK', { KUNNR: k, KKBER: '1000' }, 'SKFOR', 'SAUFT', 'SSOBL'); if (x) ctx.db.update('KNKK', { KUNNR: k, KKBER: '1000' }, { SKFOR: r2(x.SKFOR + c.skfor), SAUFT: r2(x.SAUFT + c.sauft), SSOBL: r2(x.SSOBL + c.ssobl) }); }
  for (const [k, x] of ctx.need) { const y = m.get(k); if (y) { y.o = r3(y.o + x.o); y.d = r3(y.d + x.d); } else m.set(k, x); }
  return result;
};

// ---- Credit: open items (SKFOR), special G/L (SSOBL) and orders not yet invoiced (SAUFT) of a credit account, in local currency
export function credit(ctx, account, field, value) { if (!account || !value) return; const c = ctx.credit.get(account) || { skfor: 0, sauft: 0, ssobl: 0 }; c[field] = r2(c[field] + value); ctx.credit.set(account, c); }
export function creditLine(ctx, account) {
  const k = get(ctx.db, 'KNKK', { KUNNR: account, KKBER: '1000' }, 'KLIMK', 'SKFOR', 'SSOBL', 'SAUFT', 'CTLPC', 'CRBLB', 'GRUPP', 'SBGRP'); if (!k) return null;
  const c = ctx.credit.get(account) || { skfor: 0, sauft: 0, ssobl: 0 }; return { ...k, used: r2(k.SKFOR + k.SSOBL + k.SAUFT + c.skfor + c.sauft + c.ssobl) };
}
