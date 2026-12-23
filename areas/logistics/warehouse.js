/* Warehouse 101 (storage location 0003 of plant 1010). Every goods movement leaves a quant in an interim area and a transfer requirement:
   receipts wait in 902 until they are put away, issues leave a negative quant in 911 until they are picked. So the quants always add up to the stock. */
import { pad, r3 } from '../../core/util.js';
import { followers } from '../../modules/mm-inventory.js';

const IN = { 101: 101, 123: 101, 531: 101, 262: 262, 561: 561, 501: 561, 701: 712, 703: 712, 707: 712, 602: 602, 651: 602, 653: 602 }, OUT = { 102: 102, 122: 102, 161: 102, 261: 261, 702: 711, 704: 711, 708: 711, 601: 601, 641: 601, 643: 601, 645: 601, 562: 561 }, AREA = { 101: '902', 102: '902', 201: '911', 202: '911', 261: '910', 262: '910', 601: '916', 602: '916', 309: '921', 310: '921', 561: '998', 711: '999', 712: '999' }, FIXED = { 921: 'TRANSFER', 998: 'AUFNAHME', 999: 'DIFF' };
const TRANSFERS = new Set(['301', '302', '303', '304', '305', '306', '309', '310', '311', '312', '313', '314', '315', '316', '321', '322', '343', '344', '349', '350', '351', '352', '411', '453', '457', '459', '541', '542']);
export const Q = { '': '', X: 'Q', S: 'S' };
const next = (ctx, object, lgnum) => ctx.number(object, '01', { sub: lgnum });

// Adds dq to a quant (material, batch, kind of stock in one bin). An empty quant goes away. Bins keep count.
export function quant(ctx, k, dq, more = {}) {
  const { db } = ctx, w = { LGNUM: k.LGNUM, LGTYP: k.LGTYP, LGPLA: k.LGPLA, MATNR: k.MATNR, CHARG: k.CHARG, BESTQ: k.BESTQ }, q = db.one('LQUA', w), rack = k.LGTYP < '900', full = q && r3(q.GESME + dq);
  if (q) { if (!full && !r3(q.EINME) && !r3(q.AUSME)) db.delete('LQUA', { LGNUM: k.LGNUM, LQNUM: q.LQNUM }); else db.update('LQUA', { LGNUM: k.LGNUM, LQNUM: q.LQNUM }, { GESME: full, VERME: r3(full - q.AUSME), ...(dq < 0 ? { ADATU: ctx.date, AZEIT: ctx.time } : { EDATU: ctx.date, EZEIT: ctx.time }), ...more }); }
  else db.insert('LQUA', { LGNUM: k.LGNUM, LQNUM: next(ctx, 'LVS_LQNUM', k.LGNUM), ...w, WERKS: k.WERKS, LGORT: k.LGORT, BDATU: ctx.date, BZEIT: ctx.time, WDATU: k.WDATU || ctx.date, MEINS: k.MEINS, GESME: r3(dq), VERME: r3(dq), VFDAT: k.VFDAT, BETYP: k.BETYP, BENUM: k.BENUM, ...more });
  if (rack) { const n = db.count('LQUA', { LGNUM: k.LGNUM, LGTYP: k.LGTYP, LGPLA: k.LGPLA }); db.update('LAGP', { LGNUM: k.LGNUM, LGTYP: k.LGTYP, LGPLA: k.LGPLA }, { ANZQU: n, KZLER: n ? '' : 'X' }); }
}
followers.push((ctx, doc) => {
  const { db } = ctx, heads = new Map(); if (!db.count('T320')) return; const managed = new Map();
  for (const s of doc.segs) {
    if (!s.LGORT || s.SOBKZ) continue; const at = s.WERKS + s.LGORT; if (!managed.has(at)) managed.set(at, db.one('T320', { WERKS: s.WERKS, LGORT: s.LGORT })?.LGNUM); const lgnum = managed.get(at); if (!lgnum) continue;
    const plus = s.SHKZG === 'S', bw = TRANSFERS.has(s.BWART) ? (plus ? 309 : 310) : plus ? IN[s.BWART] || 202 : OUT[s.BWART] || 201, type = AREA[bw], ref = s.AUFNR?.slice(-10) || s.KOSTL || (s.KZBEW === 'B' ? s.EBELN : s.MBLNR), bin = FIXED[type] || (['902', '916'].includes(type) ? s.MBLNR : ref), bestq = Q[s.INSMK] ?? '', betyp = s.KZBEW === 'B' ? 'B' : s.AUFNR ? 'F' : s.KOSTL ? 'K' : 'M';
    quant(ctx, { LGNUM: lgnum, LGTYP: type, LGPLA: bin, MATNR: s.MATNR, WERKS: s.WERKS, LGORT: s.LGORT, CHARG: s.CHARG || '', BESTQ: bestq, MEINS: s.MEINS, VFDAT: s.VFDAT, BETYP: betyp, BENUM: ref, WDATU: doc.budat }, plus ? s.MENGE : -s.MENGE);
    if (doc.lvs) continue; const k = lgnum + bw + bin; if (!heads.has(k)) {
      const tb = { LGNUM: lgnum, TBNUM: next(ctx, 'LVS_TBNUM', lgnum) }; heads.set(k, { tb, n: 0 });
      db.insert('LTBK', { ...tb, STATU: '', TRART: bw === 309 || plus ? 'E' : 'A', BNAME: ctx.user, BDATU: ctx.date, BZEIT: ctx.time, BETYP: betyp, BENUM: ref, BWART: s.BWART, BWLVS: bw, ...(plus ? { VLTYP: type, VLPLA: bin } : { NLTYP: type, NLPLA: bin }), PDATU: ctx.date, PZEIT: ctx.time, MBLNR: doc.mblnr, MJAHR: doc.mjahr });
    }
    const h = heads.get(k); db.insert('LTBP', { ...h.tb, TBPOS: ++h.n, MATNR: s.MATNR, WERKS: s.WERKS, LGORT: s.LGORT, BESTQ: bestq, CHARG: s.CHARG, MENGE: s.MENGE, MEINS: s.MEINS, MENGA: s.MENGE, ALTME: s.MEINS, UMREZ: 1, UMREN: 1, MBPOS: s.ZEILE, WDATU: doc.budat, VFDAT: s.VFDAT });
  }
  for (const h of heads.values()) db.update('LTBK', h.tb, { ANZPS: h.n });
});

// Where goods are put away: next to the same material, on its fixed shelf, or in the next empty rack bin.
function place(ctx, lgnum, p) {
  const { db } = ctx, m = db.one('MLGN', { MATNR: p.MATNR, LGNUM: lgnum }) || {}, type = m.LTKZE || '001', fixed = db.one('MLGT', { MATNR: p.MATNR, LGNUM: lgnum, LGTYP: type })?.LGPLA; if (fixed) return { LGTYP: type, LGPLA: fixed };
  const same = db.select('LQUA', { LGNUM: lgnum, MATNR: p.MATNR, CHARG: p.CHARG, BESTQ: p.BESTQ, LGTYP: { op: '<', v: '900' } }, { limit: 1 })[0]; if (same) return { LGTYP: same.LGTYP, LGPLA: same.LGPLA };
  const free = db.select('LAGP', { LGNUM: lgnum, LGTYP: '001', KZLER: 'X', SKZUE: '' }, { order: 'REIHF', limit: 1 })[0]; if (!free) ctx.error('L3', '009', `No empty storage bin found in storage type 001 of warehouse ${lgnum}`); return { LGTYP: '001', LGPLA: free.LGPLA };
}
// LT04 { lgnum, tbnum: one or a list }: transfer orders for transfer requirements. What cannot be picked yet stays open.
function LT04(ctx, p) {
  const { db } = ctx, lgnum = p.lgnum, out = [];
  for (const tbnum of [p.tbnum].flat()) {
    const key = { LGNUM: lgnum, TBNUM: tbnum }, h = db.one('LTBK', key); if (!h || h.STATU === 'E') ctx.error('L3', '509', `Transfer requirement ${tbnum} does not exist or is completed`);
    const inward = !!h.VLTYP, all = db.select('LTBP', key, { order: 'TBPOS' }), moves = [];
    for (const b of all.filter(b => !b.ELIKZ)) {
      let left = r3(b.MENGE - b.TAMEN); const same = { MATNR: b.MATNR, WERKS: b.WERKS, LGORT: b.LGORT, CHARG: b.CHARG, BESTQ: b.BESTQ, MEINS: b.MEINS, VFDAT: b.VFDAT, WDATU: b.WDATU }, area = { LGTYP: h.VLTYP || h.NLTYP, LGPLA: h.VLPLA || h.NLPLA }, was = moves.length;
      if (inward) { moves.push({ b, q: left, from: area, to: place(ctx, lgnum, b), same }); reserve(ctx, lgnum, moves.at(-1)); left = 0; }
      else for (const q of db.select('LQUA', { LGNUM: lgnum, MATNR: b.MATNR, CHARG: b.CHARG, BESTQ: b.BESTQ, LGTYP: { op: '<', v: '900' }, VERME: { op: '>', v: 0 } }, { order: 'WDATU, LQNUM' })) { if (left <= 0) break; const n = Math.min(left, q.VERME); moves.push({ b, q: n, from: { LGTYP: q.LGTYP, LGPLA: q.LGPLA }, to: area, same }); reserve(ctx, lgnum, moves.at(-1)); left = r3(left - n); }
      if (moves.length > was) db.update('LTBP', { ...key, TBPOS: b.TBPOS }, { TAMEN: r3(b.MENGE - left), TAMEA: r3(b.MENGE - left), ELIKZ: left ? '' : 'X' });
    }
    if (!moves.length) continue; const ta = { LGNUM: lgnum, TANUM: next(ctx, 'LVS_TANUM', lgnum) };
    db.insert('LTAK', { ...ta, BWART: h.BWART, BWLVS: h.BWLVS, TRART: h.TRART, BDATU: ctx.date, BZEIT: ctx.time, BNAME: ctx.user, TBNUM: tbnum, MBLNR: h.MBLNR, MJAHR: h.MJAHR, BETYP: h.BETYP, BENUM: h.BENUM, NOITM: moves.length });
    moves.forEach((m, i) => { const { VFDAT, WDATU, ...s } = m.same; db.insert('LTAP', { ...ta, TAPOS: i + 1, TBPOS: m.b.TBPOS, ...s, ALTME: s.MEINS, UMREZ: 1, UMREN: 1, WDATU, VFDAT, MBPOS: m.b.MBPOS, VLTYP: m.from.LGTYP, VLBER: '001', VLPLA: m.from.LGPLA, VSOLM: m.q, VSOLA: m.q, VLQNR: m.vlqnr, NLTYP: m.to.LGTYP, NLBER: '001', NLPLA: m.to.LGPLA, NSOLM: m.q, NSOLA: m.q, MAKTX: db.one('MAKT', { MATNR: s.MATNR, SPRAS: 'E' })?.MAKTX }); db.update('LTBP', { ...key, TBPOS: m.b.TBPOS }, { TANUM: ta.TANUM, TDATU: ctx.date, TZEIT: ctx.time }); });
    const now = db.select('LTBP', key); db.update('LTBK', key, { STATU: now.every(b => b.ELIKZ) ? 'E' : 'T' }); out.push(ta.TANUM);
  }
  return { tanum: out };
}
// Between creation and confirmation the quantity is planned out of one quant and into the other.
function reserve(ctx, lgnum, m) {
  const { db } = ctx, w = x => ({ LGNUM: lgnum, ...x, MATNR: m.same.MATNR, CHARG: m.same.CHARG, BESTQ: m.same.BESTQ }), a = db.one('LQUA', w(m.from)); m.vlqnr = a?.LQNUM; if (a) db.update('LQUA', { LGNUM: lgnum, LQNUM: a.LQNUM }, { AUSME: r3(a.AUSME + m.q), VERME: r3(a.GESME - a.AUSME - m.q) });
  const b = db.one('LQUA', w(m.to)); if (b) db.update('LQUA', { LGNUM: lgnum, LQNUM: b.LQNUM }, { EINME: r3(b.EINME + m.q) }); else quant(ctx, { ...w(m.to), ...m.same }, 0, { EINME: m.q });
}
// LT12 { lgnum, tanum: one or a list, found?: { 'TANUM/TAPOS': quantity } }: confirms. What is missing goes to the difference area 999. When goods are picked, the rest is asked for again.
function LT12(ctx, p) {
  const { db } = ctx, lgnum = p.lgnum; for (const tanum of [p.tanum].flat()) {
    const key = { LGNUM: lgnum, TANUM: tanum }, h = db.one('LTAK', key); if (!h) ctx.error('L3', '580', `Transfer order ${tanum} does not exist`); if (h.KQUIT) ctx.error('L3', '571', `Transfer order ${tanum} is already confirmed`);
    for (const t of db.select('LTAP', key, { order: 'TAPOS' })) {
      const w = (typ, pla) => ({ LGNUM: lgnum, LGTYP: typ, LGPLA: pla, MATNR: t.MATNR, CHARG: t.CHARG, BESTQ: t.BESTQ, WERKS: t.WERKS, LGORT: t.LGORT, MEINS: t.MEINS, VFDAT: t.VFDAT, WDATU: t.WDATU }), n = t.VSOLM, is = Math.min(n, p.found?.[tanum + '/' + Number(t.TAPOS)] ?? n), miss = r3(n - is);
      for (const [k, f, dq] of [[w(t.VLTYP, t.VLPLA), 'AUSME', -n], [w(t.NLTYP, t.NLPLA), 'EINME', n]]) { const { WERKS, LGORT, MEINS, VFDAT, WDATU, ...id } = k, q = db.one('LQUA', id); if (q) db.update('LQUA', { LGNUM: lgnum, LQNUM: q.LQNUM }, { [f]: Math.max(0, r3(q[f] - n)) }); quant(ctx, k, f === 'EINME' ? is : dq); }
      if (miss) { quant(ctx, w('999', 'DIFF'), miss); if (t.NLTYP > '900' && h.TBNUM) { const b = { LGNUM: lgnum, TBNUM: h.TBNUM }, r = db.one('LTBP', { ...b, TBPOS: t.TBPOS }), left = r3(r.TAMEN - miss); db.update('LTBP', { ...b, TBPOS: t.TBPOS }, { TAMEN: left, TAMEA: left, ELIKZ: '' }); db.update('LTBK', b, { STATU: 'T' }); } }
      db.update('LTAP', { ...key, TAPOS: t.TAPOS }, { PQUIT: 'X', QDATU: ctx.date, QZEIT: ctx.time, QNAME: ctx.user, VISTM: is, VISTA: is, NISTM: is, NISTA: is, ...(miss && { VDIFM: miss, VDIFA: miss, KZDIF: 'X', DLTYP: '999', DLPLA: 'DIFF', DMENG: miss, DMENA: miss }) });
    }
    db.update('LTAK', key, { KQUIT: 'X', QDATU: ctx.date, STDAT: h.BDATU, STUZT: h.BZEIT, ENDAT: ctx.date, ENUZT: ctx.time });
  }
  return { confirmed: [p.tanum].flat().length };
}
// LT01 { lgnum, matnr, werks, lgort, menge, charg?, bestq?, from: { LGTYP, LGPLA }, to: { LGTYP, LGPLA } }: moves goods from bin to bin, without a requirement
function LT01(ctx, p) {
  const { db } = ctx, meins = db.one('MARA', { MATNR: p.matnr }).MEINS, same = { MATNR: p.matnr, WERKS: p.werks, LGORT: p.lgort, CHARG: p.charg || '', BESTQ: p.bestq || '', MEINS: meins }, q = db.one('LQUA', { LGNUM: p.lgnum, ...p.from, MATNR: p.matnr, CHARG: same.CHARG, BESTQ: same.BESTQ }); if (!q || q.VERME < p.menge) ctx.error('L3', '009', `Not enough stock of material ${p.matnr} in storage bin ${p.from.LGPLA}`); if (!db.count('LAGP', { LGNUM: p.lgnum, ...p.to })) ctx.error('L3', '500', `Storage bin ${p.to.LGPLA} does not exist`);
  const m = { q: p.menge, from: p.from, to: p.to, same: { ...same, VFDAT: q.VFDAT, WDATU: q.WDATU } }, ta = { LGNUM: p.lgnum, TANUM: next(ctx, 'LVS_TANUM', p.lgnum) }; reserve(ctx, p.lgnum, m);
  db.insert('LTAK', { ...ta, BWLVS: 999, TRART: 'U', BDATU: ctx.date, BZEIT: ctx.time, BNAME: ctx.user, NOITM: 1 }); db.insert('LTAP', { ...ta, TAPOS: 1, ...same, ALTME: meins, UMREZ: 1, UMREN: 1, WDATU: q.WDATU, VFDAT: q.VFDAT, VLTYP: p.from.LGTYP, VLBER: '001', VLPLA: p.from.LGPLA, VSOLM: p.menge, VSOLA: p.menge, VLQNR: q.LQNUM, NLTYP: p.to.LGTYP, NLBER: '001', NLPLA: p.to.LGPLA, NSOLM: p.menge, NSOLA: p.menge, MAKTX: db.one('MAKT', { MATNR: p.matnr, SPRAS: 'E' })?.MAKTX }); return { tanum: ta.TANUM };
}
export default { LT01, LT04, LT12 };
