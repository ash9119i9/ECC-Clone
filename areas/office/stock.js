/* Material documents by hand: cancel (MBST), receipts without an order (MB1C), receipt from production (MB31), issue with or without a reservation (MB1A), change of texts (MB02), reservations (MB21, MB22),
   and the goods movements that failed with a confirmation (COGI). */
import { pad, r2, r3 } from '../../core/util.js';
import { goodsMovement } from '../../modules/mm-inventory.js';
import orders from '../production/orders.js';
import { handlers as packaging } from '../edges/07-sales.js';
import { need } from './kit.js';

const headOf = (ctx, p) => ctx.db.one('MKPF', { MBLNR: p.mblnr || '', MJAHR: p.mjahr || ctx.date.slice(0, 4) }) || ctx.error('M7', '336', `Material docmt ${p.mblnr} ${p.mjahr || ''}  does not exist`);
/* What an issue takes from a reservation, or a cancelled one gives back. */
export function reserved(ctx, doc) {
  const { db } = ctx; for (const s of db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr, XAUTO: '' }, { fields: ['RSNUM', 'RSPOS', 'MENGE', 'DMBTR', 'SMBLN', 'KZEAR'] })) {
    const b = +s.RSNUM && db.one('RESB', { RSNUM: s.RSNUM, RSPOS: s.RSPOS }); if (!b) continue; const g = s.SMBLN ? -1 : 1, n = r3(b.ENMNG + g * s.MENGE); db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS, RSART: b.RSART }, { ENMNG: n, ENWRT: r2(b.ENWRT + g * s.DMBTR), KZEAR: n >= b.BDMNG || (g > 0 && s.KZEAR) ? 'X' : '' });
  }
  return doc;
}
/* MBST { mblnr, mjahr, budat, items: [line numbers] or all }: takes a material document back with the opposite movement type (T156-XSTBW). */
function MBST(ctx, p) {
  const { db } = ctx, h = headOf(ctx, p), budat = p.budat || ctx.date, all = db.select('MSEG', { MBLNR: h.MBLNR, MJAHR: h.MJAHR, XAUTO: '' }, { order: 'ZEILE' }), done = new Set(db.select('MSEG', { SMBLN: h.MBLNR, SJAHR: h.MJAHR, MATNR: [...new Set(all.map(s => s.MATNR))], WERKS: [...new Set(all.map(s => s.WERKS))] }, { fields: ['SMBLP'] }).map(s => s.SMBLP)), want = p.items && new Set(p.items.map(z => pad(z, 4))), list = all.filter(s => !done.has(s.ZEILE) && (!want || want.has(s.ZEILE)));
  if (!list.length) ctx.error('M7', '067', `All items of document ${h.MBLNR} already cancelled/reversed`); const lost = want && [...want].find(z => !all.some(s => s.ZEILE === z)); if (lost) ctx.error('M7', '061', 'Document does not contain any items');
  if (h.VGART === 'WL' || h.VGART === 'WS' || h.VGART === 'IB' || all[0].SMBLN) ctx.error('M7', '189', `Document ${h.MBLNR} cannot be changed, cancelled, or copied`);
  const f = list[0], back = bw => pad(+bw + 1, 3), ref = s => ({ smbln: h.MBLNR, sjahr: h.MJAHR, smblp: s.ZEILE });
  if (f.KZBEW === 'F') return list.map(s => orders.MIGO_GO(ctx, { aufnr: s.AUFNR, menge: s.MENGE, lgort: s.LGORT, budat, cancel: true, smbln: h.MBLNR, sjahr: h.MJAHR })).at(-1);
  if (f.AUFNR && f.BWART === '261' && +f.RSNUM && db.count('AFPO', { AUFNR: f.AUFNR })) return orders.MB26(ctx, { cancel: true, aufnr: f.AUFNR, budat, items: list.map(s => ({ matnr: s.MATNR, werks: s.WERKS, lgort: s.LGORT, menge: s.MENGE, rspos: s.RSPOS, ...ref(s) })) });
  if (f.KZBEW === 'B') return goodsMovement(ctx, { bwart: back(f.BWART), budat, bldat: h.BLDAT, xblnr: h.XBLNR, bktxt: p.bktxt, items: list.map(s => ({ ebeln: s.EBELN, ebelp: s.EBELP, matnr: s.MATNR, werks: s.WERKS, lgort: s.LGORT, charg: s.CHARG, menge: s.ERFMG, ...ref(s) })) });
  return reserved(ctx, goodsMovement(ctx, { bwart: back(f.BWART), budat, bldat: h.BLDAT, xblnr: h.XBLNR, bktxt: p.bktxt, items: list.map(s => ({ ...ref(s), werks: s.WERKS, menge: s.MENGE, ...(+s.RSNUM && { RSNUM: s.RSNUM, RSPOS: s.RSPOS }) })) }));
}
/* Only the movement types of the transaction (T158B). Other fields as in MIGO. */
const enter = types => (ctx, p) => { const bw = String(p.bwart || '').slice(0, 3); if (!types.includes(bw)) ctx.error('M7', '873', `Movement type ${bw} is not allowed`); return goodsMovement(ctx, p); };
const MB1C = enter(['501', '502', '511', '531', '561', '562', '451', '453']), issue = enter(['201', '202', '221', '261', '551', '552', '553', '555']);
/* MB1A { bwart, items } or { rsnum, items?: [{ rspos, menge, lgort, last }] }: issues what a reservation still asks for. */
function MB1A(ctx, p) {
  if (/^62/.test(p.bwart)) return packaging.MB1A(ctx, p); if (!p.rsnum) return issue(ctx, p); const { db } = ctx, h = manual(ctx, p.rsnum), rows = db.select('RESB', { RSNUM: h.RSNUM }, { order: 'RSPOS' }), list = p.items ? p.items.map(i => { const b = rows.find(b => +b.RSPOS === +i.rspos) || ctx.error('M7', '675', `Item ${i.rspos} does not exist in reservation ${h.RSNUM}`); if (b.XLOEK) ctx.error('M7', '674', `Item ${i.rspos} of the reservation ${h.RSNUM} is deleted`); return { b, n: i.menge ?? r3(b.BDMNG - b.ENMNG), i }; }) : rows.filter(b => !b.XLOEK && !b.KZEAR).map(b => ({ b, n: r3(b.BDMNG - b.ENMNG), i: {} }));
  if (!list.length || list.some(x => !x.b.XWAOK)) ctx.error('M7', '848', 'No reservation items exist for the specified data');
  return reserved(ctx, goodsMovement(ctx, { bwart: h.BWART, budat: p.budat, bldat: p.bldat, xblnr: p.xblnr, bktxt: p.bktxt, items: list.map(({ b, n, i }) => ({ matnr: b.MATNR, werks: b.WERKS, lgort: i.lgort || b.LGORT, menge: n, kostl: h.KOSTL || undefined, aufnr: h.AUFNR || undefined, umlgo: h.UMLGO || undefined, text: b.SGTXT, RSNUM: b.RSNUM, RSPOS: b.RSPOS, ...(i.last && { KZEAR: 'X' }) })) }));
}
const MB31 = (ctx, p) => (need(ctx, p, 'aufnr', 'menge'), orders.MIGO_GO(ctx, p));
/* MB02 { mblnr, mjahr, bktxt, xblnr, items: [{ zeile, text, wempf, ablad }] }: only texts, never quantities. SAP writes no change document for this. */
function MB02(ctx, p) {
  const { db } = ctx, h = headOf(ctx, p), k = { MBLNR: h.MBLNR, MJAHR: h.MJAHR }; if (p.bktxt !== undefined || p.xblnr !== undefined) db.update('MKPF', k, { ...(p.bktxt !== undefined && { BKTXT: p.bktxt.slice(0, 25) }), ...(p.xblnr !== undefined && { XBLNR: p.xblnr.slice(0, 16) }) });
  for (const i of p.items || []) { const w = { ...k, ZEILE: pad(i.zeile, 4) }; if (!db.count('MSEG', w)) ctx.error('M7', '061', 'Document does not contain any items'); if (i.menge !== undefined) ctx.error('M7', '189', `Document ${h.MBLNR} cannot be changed, cancelled, or copied`); db.update('MSEG', w, { ...(i.text !== undefined && { SGTXT: i.text.slice(0, 50) }), ...(i.wempf !== undefined && { WEMPF: i.wempf.slice(0, 12) }), ...(i.ablad !== undefined && { ABLAD: i.ablad.slice(0, 25) }) }); } return k;
}

// ---------- Reservations by hand
function manual(ctx, rsnum) { const { db } = ctx, h = db.one('RKPF', { RSNUM: pad(rsnum, 10) }) || ctx.error('M7', '520', `Reservation ${rsnum} does not exist`); if (db.count('RESB', { RSNUM: h.RSNUM, BDART: ['AR', 'BB'] })) ctx.error('M7', '522', 'Reservation created automatically. No manual changes possible'); return h; }
/* MB21 { bwart 201, 261 or 311, rsdat, kostl, aufnr, umlgo, wempf, items: [{ matnr, werks, lgort, menge, bdter, text }] } -> { rsnum } */
function MB21(ctx, p) {
  need(ctx, p, 'bwart', 'items'); const { db } = ctx, rsdat = p.rsdat || ctx.date; if (!['201', '261', '311'].includes(p.bwart)) ctx.error('M7', '500', `Reservation for ${p.bwart} is not possible. (Choose another movement type)`); if (p.bwart === '201' && !p.kostl) ctx.error('M7', '018', 'Enter Cost Center'); if (p.bwart === '261' && !p.aufnr) ctx.error('KD', '006', 'Enter an existing order'); if (p.bwart === '311' && !p.umlgo) ctx.error('00', '055', 'Fill in all required entry fields');
  if (p.kostl && !db.select('CSKS', { KOKRS: '1000', KOSTL: p.kostl, DATBI: { op: '>=', v: rsdat }, DATAB: { op: '<=', v: rsdat } }).length) ctx.error('M7', '231', `Specified cost center ${p.kostl} does not exist`);
  const rsnum = ctx.number('RESB', '01'); db.insert('RKPF', { RSNUM: rsnum, KZVER: p.bwart === '311' ? 'U' : p.bwart === '261' ? 'F' : 'K', XCALE: 'X', RSDAT: rsdat, USNAM: ctx.user, BWART: p.bwart, KOSTL: p.kostl, AUFNR: p.aufnr, WEMPF: p.wempf, KOKRS: '1000', ...(p.umlgo && { UMWRK: p.items[0].werks, UMLGO: p.umlgo }) });
  p.items.forEach((i, n) => {
    const c = db.one('MARC', { MATNR: i.matnr || '', WERKS: i.werks || '' }) || ctx.error('M3', '351', `Material ${i.matnr} not maintained in plant ${i.werks}`); if (c.LVORM) ctx.error('M7', '127', `Material ${i.matnr} ${i.werks}  flagged for deletion`); if (!(i.menge > 0)) ctx.error('M7', '508', 'The reserved quantity is zero'); const m = db.one('MARA', { MATNR: i.matnr }), v = db.one('MBEW', { MATNR: i.matnr, BWKEY: i.werks, BWTAR: '' });
    db.insert('RESB', { RSNUM: rsnum, RSPOS: pad(n + 1, 4), BDART: 'MR', XWAOK: 'X', MATNR: i.matnr, WERKS: i.werks, LGORT: i.lgort, BDTER: i.bdter || rsdat, BDMNG: i.menge, MEINS: m.MEINS, ERFMG: i.menge, ERFME: m.MEINS, UMREZ: 1, UMREN: 1, SHKZG: 'H', BWART: p.bwart, AUFNR: p.aufnr, SGTXT: i.text, WAERS: 'INR', GPREIS: v ? r2((v.VPRSV === 'S' ? v.STPRS : v.VERPR) / (v.PEINH || 1)) : 0, PEINH: 1, KZVBR: p.bwart === '311' ? '' : 'V' });
  });
  return { rsnum };
}
/* MB22 { rsnum, items: [{ rspos, menge?, delete?, last?: nothing more will be taken, xwaok? }] } */
function MB22(ctx, p) {
  need(ctx, p, 'rsnum', 'items'); const { db } = ctx, h = manual(ctx, p.rsnum); for (const i of p.items) {
    const k = { RSNUM: h.RSNUM, RSPOS: pad(i.rspos, 4) }, b = db.one('RESB', k) || ctx.error('M7', '675', `Item ${i.rspos} does not exist in reservation ${h.RSNUM}`); if (b.XLOEK && !i.delete) ctx.error('M7', '674', `Item ${i.rspos} of the reservation ${h.RSNUM} is deleted`); if (i.menge !== undefined && !(i.menge > 0)) ctx.error('M7', '508', 'The reserved quantity is zero');
    db.update('RESB', { ...k, RSART: b.RSART }, { ...(i.menge && { BDMNG: i.menge, ERFMG: i.menge, KZEAR: b.ENMNG >= i.menge ? 'X' : '' }), ...(i.delete !== undefined && { XLOEK: i.delete ? 'X' : '' }), ...(i.last !== undefined && { KZEAR: i.last ? 'X' : '' }), ...(i.xwaok !== undefined && { XWAOK: i.xwaok }) });
  } return { rsnum: h.RSNUM };
}

// ---------- Goods movements that failed. AFFW keeps them with the message until someone posts or deletes them.
/* COGI { items: [{ weblnr, weblpos, lgort?, menge? }], budat, action: 'post' or 'delete' } -> { posted: [material documents], deleted } */
function COGI(ctx, p) {
  need(ctx, p, 'items'); const { db } = ctx, out = { posted: [], deleted: 0 };
  for (const i of p.items) {
    const k = { WEBLNR: i.weblnr || '', WEBLPOS: i.weblpos || '0001' }, f = db.one('AFFW', k) || ctx.error('RU', '176', 'Confirmation does not exist or has been cancelled');
    if (p.action !== 'delete') {
      const o = db.one('AUFK', { AUFNR: f.AUFNR }), b = db.one('RESB', { RSNUM: f.RSNUM, RSPOS: f.RSPOS }), menge = i.menge ?? f.ERFMG, lgort = i.lgort || f.LGORT; if (o.PHAS3) ctx.error('RU', '494', `Order ${f.AUFNR} is closed`);
      const doc = goodsMovement(ctx, { bwart: f.BWART, budat: p.budat || ctx.date, bldat: p.budat || ctx.date, items: [{ matnr: f.MATNR, werks: f.WERKS, lgort, menge, aufnr: f.AUFNR, ...(f.SOBKZ === 'E' && { sobkz: 'E', vbeln: f.KDAUF, posnr: f.KDPOS }), RSNUM: f.RSNUM, RSPOS: f.RSPOS, AUFPL: f.AUFPL, APLZL: f.APLZL, AUFPS: 1 }] });
      const v = db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr }, { fields: ['DMBTR'] }).reduce((s, x) => s + x.DMBTR, 0), n = r3(b.ENMNG + menge); db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS, RSART: b.RSART }, { ENMNG: n, ENWRT: r2(b.ENWRT + v), KZEAR: n >= b.BDMNG ? 'X' : '', XFEHL: '' }); out.posted.push(doc);
      if (menge < f.ERFMG) { db.update('AFFW', k, { ERFMG: r3(f.ERFMG - menge), LAEDA: ctx.date, AENAM: ctx.user }); continue; }
    } else out.deleted++;
    db.delete('AFFW', k);
  }
  return out;
}
export default { MBST, MB1C, MB1A, MB31, MB02, MB21, MB22, COGI };
