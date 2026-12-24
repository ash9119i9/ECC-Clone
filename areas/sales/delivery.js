// Deliveries: created one by one or as a collective run, picked, goods issue posted, taken back.
import { addDays, pad, r2, r3, sum } from '../../core/util.js';
import { goodsMovement } from '../../modules/mm-inventory.js';
import { profile } from '../production/serials.js';
import { HU, follow, group, pack } from './packing.js';
import { exportData } from './trade.js';
import { flow, following, get, inDelivery, inOwnStock, inStock, message, need, open, pos, promised, requirements, tx } from './document.js';
import { orderStatus, road, textsOf } from './orders.js';

// Delivery due list for a shipping point: order items with a confirmed schedule line whose goods issue date has come. Blocked orders are left out.
export const due = (db, vstel, date, vbeln = '') => db.query(`SELECT u."VBELN" vbeln, u."POSNR" posnr, k."KUNNR" kunnr, k."VKORG" vkorg, k."VTWEG" vtweg, k."AUTLF" autlf, w."KUNNR" kunwe, p."ROUTE" route, k."VDATU" vdatu, p."LPRIO" prio,
  (SELECT SUM(e."BMENG") FROM "VBEP" e WHERE e."MANDT"=u."MANDT" AND e."VBELN"=u."VBELN" AND e."POSNR"=u."POSNR" AND e."WADAT"<=?) ok, (SELECT MAX(e."WADAT") FROM "VBEP" e WHERE e."MANDT"=u."MANDT" AND e."VBELN"=u."VBELN" AND e."POSNR"=u."POSNR" AND e."WADAT"<=? AND e."BMENG">0) planned FROM "VBUP" u CROSS JOIN "VBAP" p ON p."MANDT"=u."MANDT" AND p."VBELN"=u."VBELN" AND p."POSNR"=u."POSNR"
  JOIN "VBAK" k ON k."MANDT"=u."MANDT" AND k."VBELN"=u."VBELN" JOIN "VBUK" h ON h."MANDT"=u."MANDT" AND h."VBELN"=u."VBELN" JOIN "VBPA" w ON w."MANDT"=u."MANDT" AND w."VBELN"=u."VBELN" AND w."POSNR"='000000' AND w."PARVW"='WE'
  WHERE u."MANDT"=? AND u."LFSTA" IN ('A','B') AND p."VSTEL"=? AND p."ABGRU"='' AND k."LIFSK"='' AND h."CMGST"<>'B' AND k."VBTYP" IN ('C','I') ${vbeln ? 'AND u."VBELN"=?' : ''} ORDER BY p."LPRIO", k."VDATU", u."VBELN", u."POSNR"`, date, date, db.mandt, vstel, ...(vbeln ? [vbeln] : [])).filter(x => x.ok > 0);
const OWN = db => db.table('LIKP').byName.ZZVEHNO; // fields that this company has added
const sentOf = (db, vbeln, posnr) => r3(sum(following(db, vbeln, posnr, 'J', 'T'), f => f.RFMNG));

const ITEM = 'NETWR VBELN POSNR UEPOS MATNR WERKS UMVKZ UMVKN KWMENG KZTLF FKREL ROUTE BRGEW NTGEW LPRIO PSTYV MATKL KDMAT PRODH MEINS VRKME UEBTO UNTTO ARKTX SPART PRCTR SHKZG SOBKZ KNTTP KZVBR KZBWS CUOBJ'.split(' ');
// Goods made for an order item lie in its own stock (MSKA). What is already in a delivery is not free.
const own = l => l.SOBKZ === 'E', waiting = (db, vbeln, posnr) => r3(sum(db.select('LIPS', { VGBEL: vbeln, VGPOS: posnr }, { fields: ['VBELN', 'POSNR', 'LGMNG'] }).filter(l => db.count('VBUP', { VBELN: l.VBELN, POSNR: l.POSNR, WBSTA: 'A' })), l => l.LGMNG));
const stockFor = (db, l, vbeln, posnr) => own(l) ? inOwnStock(db, l.MATNR, l.WERKS, vbeln, posnr) : inStock(db, l.MATNR, l.WERKS);
/* One delivery for one ship-to party. rows: [{ vbeln, posnr, ok }] ok: quantity allowed in sales units. partial: the goods may come in several deliveries. */
function build(ctx, { rows, vstel, lfart, whole }) {
  const planned = rows.map(x => x.planned || '').sort().at(-1), date = open(planned > ctx.date ? planned : ctx.date), { db } = ctx, // the goods leave on the day the order promised, or today when that has passed
    back = lfart === 'LR', type = db.one('TVLK', { LFART: lfart }), take = [];
  for (const x of rows) {
    const p = get(db, 'VBAP', { VBELN: x.vbeln, POSNR: x.posnr }, ...ITEM), umv = p.UMVKZ / p.UMVKN, sent = r3(sentOf(db, x.vbeln, x.posnr) / umv); let q = r3(Math.min(x.ok, p.KWMENG) - sent); if (q <= 0) continue;
    if (!back) { const here = stockFor(db, p, p.VBELN, p.POSNR), free = r3(sum(here, s => s.LABST) - (own(p) ? waiting(db, p.VBELN, p.POSNR) : promised(ctx, p.MATNR, p.WERKS).d)), can = Math.max(0, Math.floor(free / umv)); if (can < q && (whole || p.KZTLF === 'C')) { if (whole) return null; continue; } q = Math.min(q, can); if (q <= 0) { if (whole) return null; continue; } need(ctx, p.MATNR, p.WERKS, 'd', r3(q * umv)); p.place = here[0]?.LGORT; }
    take.push({ p, q, umv, sent });
  }
  if (!take.length) return null;
  const k = get(db, 'VBAK', { VBELN: take[0].p.VBELN }), v = get(db, 'VBKD', { VBELN: k.VBELN, POSNR: pos(0) }, 'INCO1', 'INCO2', 'KDGRP', 'BZIRK'), w = get(db, 'VBPA', { VBELN: k.VBELN, POSNR: pos(0), PARVW: 'WE' }), vbeln = ctx.number('RV_BELEG', type.NUMKI), first = take[0].p, days = Math.ceil(db.one('TVRO', { ROUTE: first.ROUTE })?.TRAZT || 0);
  const kg = f => r3(sum(take, t => t.p[f] / t.p.KWMENG * t.q)); if (whole && !back && take.length < rows.length) ctx.error('VL', '367', 'An item is missing for the complete delivery');
  db.insert('LIKP', { VBELN: vbeln, ERNAM: ctx.user, ERZET: ctx.time, ERDAT: ctx.date, BZIRK: v.BZIRK, VSTEL: vstel, VKORG: k.VKORG, LFART: lfart, AUTLF: k.AUTLF, KZAZU: 'X', WADAT: date, LDDAT: date, TDDAT: date, KODAT: date, LFDAT: open(addDays(date, days)), GRUPP: k.GRUPP, SBGRP: k.SBGRP, CMWAE: k.CMWAE, INCO1: v.INCO1, INCO2: v.INCO2, ROUTE: first.ROUTE, VBTYP: type.VBTYP, LPRIO: first.LPRIO, VSBED: k.VSBED, KUNNR: w.KUNNR, KUNAG: k.KUNNR, KDGRP: v.KDGRP, BTGEW: kg('BRGEW'), NTGEW: kg('NTGEW'), GEWEI: 'KG', ANZPK: back ? 0 : packages(take), TRAGR: '0001', FKARV: back ? '' : 'F2', FKDAT: date, VKBUR: k.VKBUR, KNKLI: k.KNKLI, KKBER: k.KKBER, CTLPC: k.CTLPC, ...(w.LAND1 !== 'IN' && !back && { EXNUM: exportData(ctx, { waers: k.WAERK, items: take.map(({ p, q }, i) => ({ posnr: pos((i + 1) * 10), matnr: p.MATNR, werks: p.WERKS, value: r2(p.NETWR / p.KWMENG * q), pstyv: p.PSTYV })) }) }), BLDAT: ctx.date, STWAE: 'INR', TCODE: ctx.tcode, IMWRK: '', FKAIV: '', BOLNR: '' });
  for (const [f, kunnr, adrnr] of [['WE', w.KUNNR, w.ADRNR], ['AG', k.KUNNR, get(db, 'VBPA', { VBELN: k.VBELN, POSNR: pos(0), PARVW: 'AG' }, 'ADRNR').ADRNR]]) db.insert('VBPA', { VBELN: vbeln, POSNR: pos(0), PARVW: f, KUNNR: kunnr, ADRNR: adrnr, LAND1: w.LAND1, LZONE: w.LZONE, XCPDK: w.XCPDK, ADRDA: w.ADRDA });
  if (!back) textsOf(ctx, vbeln, k.VBELN); let bills = false; take.forEach(({ p, q, umv, sent }, i) => {
    const posnr = pos((i + 1) * 10), base = r3(q * umv), o = p.VBELN === k.VBELN ? k : get(db, 'VBAK', { VBELN: p.VBELN }), fk = p.FKREL === 'A'; bills ||= fk;
    db.insert('LIPS', { VBELN: vbeln, POSNR: posnr, UEPOS: +p.UEPOS ? pos((take.findIndex(t => t.p.VBELN === p.VBELN && t.p.POSNR === p.UEPOS) + 1) * 10) : '', PSTYV: p.PSTYV, ERNAM: ctx.user, ERZET: ctx.time, ERDAT: ctx.date, MATNR: p.MATNR, MATWA: p.MATNR, MATKL: p.MATKL, WERKS: p.WERKS, LGORT: back ? '0002' : p.place, KDMAT: p.KDMAT, PRODH: p.PRODH, LFIMG: q, MEINS: p.MEINS, VRKME: p.VRKME, UMVKZ: p.UMVKZ, UMVKN: p.UMVKN, NTGEW: r3(p.NTGEW / p.KWMENG * q), BRGEW: r3(p.BRGEW / p.KWMENG * q), GEWEI: 'KG', KZTLF: p.KZTLF, UEBTO: p.UEBTO, UNTTO: p.UNTTO, MBDAT: date, LGMNG: base, ORMNG: base, ARKTX: p.ARKTX, VBELV: p.VBELN, POSNV: p.POSNR, VBTYV: o.VBTYP, VGBEL: p.VBELN, VGPOS: p.POSNR, VGTYP: o.VBTYP, UPFLU: 'X', FKREL: p.FKREL, LADGR: '0001', TRAGR: '0001', BWART: back ? (own(p) ? '653' : '651') : '601', ...(own(p) && { SOBKZ: 'E', KNTTP: p.KNTTP, KZVBR: p.KZVBR, KZBWS: p.KZBWS, CUOBJ: p.CUOBJ }),
      MTART: '', KOMKZ: '', VKBUR: o.VKBUR, VKGRP: o.VKGRP, VTWEG: o.VTWEG, SPART: p.SPART, MTVFP: '02', PRCTR: p.PRCTR, KOKRS: '1000', SHKZG: p.SHKZG, KPEIN: 1, KMEIN: p.VRKME, NETPR: 0, KZBEW: 'L', SERAIL: profile(db, p.MATNR, p.WERKS) || '' });
    db.insert('VBUP', { VBELN: vbeln, POSNR: posnr, KOSTA: back ? '' : 'A', WBSTA: 'A', FKSTA: fk ? 'A' : '', GBSTA: 'A', UVALL: 'C', UVVLK: 'C', UVFAK: 'C', UVPRS: 'C', UVPIK: 'C', UVWAK: 'C' }); flow(ctx, { v: p.VBELN, pv: p.POSNR, n: vbeln, pn: posnr, from: o.VBTYP, to: type.VBTYP, q: base, meins: p.MEINS, vrkme: p.VRKME, matnr: p.MATNR });
    if (!back) { need(ctx, p.MATNR, p.WERKS, 'o', -base); inDelivery(ctx, { VBELN: vbeln, WADAT: date, KUNNR: k.KUNNR }, { POSNR: posnr, MATNR: p.MATNR, WERKS: p.WERKS, LGORT: p.place, LGMNG: base, MEINS: p.MEINS, VGBEL: p.VBELN, VGPOS: p.POSNR, SOBKZ: p.SOBKZ, KNTTP: p.KNTTP, KZVBR: p.KZVBR, KZBWS: p.KZBWS, CUOBJ: p.CUOBJ }); } db.insert('VLPMA', { MATNR: p.MATNR, VSTEL: vstel, LFDAT: open(addDays(date, days)), VKORG: k.VKORG, LFART: lfart, KUNNR: w.KUNNR, KUNAG: k.KUNNR, ERNAM: ctx.user, VBELN: vbeln, POSNR: posnr }); itemSent(ctx, p, r3(sent + q));
  });
  db.insert('VBUK', { VBELN: vbeln, VBTYP: type.VBTYP, KOSTK: back ? '' : 'A', TRSTA: back ? '' : 'A', WBSTK: 'A', FKSTK: bills ? 'A' : '', GBSTK: 'A', UVALL: 'C', UVVLK: 'C', UVFAK: 'C', UVALS: 'C', UVPRS: 'C', UVPIK: 'C', UVWAK: 'C', UVGEK: 'C', SAPRL: '700' });
  for (const o of new Set(take.map(t => t.p.VBELN))) { orderStatus(ctx, o); if (!back) requirements(ctx, o === k.VBELN ? k : get(db, 'VBAK', { VBELN: o }, 'VBELN', 'VBTYP', 'AUART', 'KUNNR')); } if (!back) message(ctx, 'V2', vbeln, 'LD00', w.KUNNR, 'WE', false); return { vbeln, items: take.length, orders: [...new Set(take.map(t => t.p.VBELN))] };
}
// A pump stands in its own crate. Small parts go into cartons of about 20 kg, never more cartons than pieces.
function packages(take) { let n = 0, kg = 0, pieces = 0; for (const { p, q } of take) { const w = p.BRGEW / p.KWMENG; if (w >= 20) n += Math.ceil(q); else { kg += w * q; pieces += Math.ceil(q); } } return Math.max(1, n + Math.min(pieces, Math.ceil(kg / 20))); }
function itemSent(ctx, p, sent) { const s = sent >= p.KWMENG ? 'C' : sent > 0 ? 'B' : 'A'; ctx.db.update('VBUP', { VBELN: p.VBELN, POSNR: p.POSNR }, { LFSTA: s, LFGSA: s, GBSTA: s === 'C' && ctx.db.count('VBUP', { VBELN: p.VBELN, POSNR: p.POSNR, FKSAA: ['A', 'B'] }) ? 'B' : s }); }

/* VL01N: { vbeln (order), vstel, date } one order. For a return order it makes a returns delivery (LR). */
export function single(ctx, p) {
  const { db } = ctx, k = get(db, 'VBAK', { VBELN: p.vbeln }, 'VBTYP', 'LIFSK', 'AUTLF', 'AUART') || ctx.error('VL', '303', `Order ${p.vbeln} does not exist`), date = p.date || ctx.date; if (k.LIFSK) ctx.error('VL', '048', `Order ${p.vbeln} is blocked for delivery: ${k.LIFSK}`); if (get(db, 'VBUK', { VBELN: p.vbeln }, 'CMGST').CMGST === 'B') ctx.error('VL', '060', `Order ${p.vbeln} is blocked by the credit check`);
  const lfart = db.one('TVAK', { AUART: k.AUART }).LFARV || ctx.error('VL', '455', `No delivery type for order type ${k.AUART}`), first = get(db, 'VBAP', { VBELN: p.vbeln, LFREL: 'X' }, 'VSTEL') || ctx.error('VL', '455', 'No items relevant for delivery'), vstel = p.vstel || first.VSTEL;
  const rows = lfart === 'LR' ? db.select('VBAP', { VBELN: p.vbeln, ABGRU: '' }, { order: 'POSNR' }).map(x => ({ vbeln: x.VBELN, posnr: x.POSNR, ok: x.KWMENG })) : due(db, vstel, date, p.vbeln); const r = rows.length && build(ctx, { rows, vstel, lfart, whole: k.AUTLF === 'X' && lfart !== 'LR' }); if (!r) ctx.error('VL', '248', `No schedule lines due for delivery up to the selected date in order ${p.vbeln}`); return r;
}
/* VL10A: { vstel, date, routes (only these) } all orders that are due. Orders of one ship-to party go together, except those that must be delivered complete. Gives the deliveries made. */
export function collective(ctx, p) {
  const { db } = ctx, date = p.date || ctx.date, groups = new Map(); for (const x of due(db, p.vstel, date)) { if (p.routes && !p.routes.includes(x.route)) continue; const k = [x.vkorg, x.vtweg, x.kunnr, x.kunwe, x.route, x.autlf ? x.vbeln : ''].join(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const out = []; for (const rows of groups.values()) { const whole = !!rows[0].autlf; if (whole && rows.length < db.count('VBAP', { VBELN: rows[0].vbeln, ABGRU: '', LFREL: 'X' })) continue; const r = trial(ctx, () => build(ctx, { rows: rows.slice(0, 40), vstel: p.vstel, lfart: 'LF', whole })); if (r) out.push(r); } group(ctx, p.vstel, out);
  return { deliveries: out };
}
// A complete delivery that turns out to be impossible must not leave a reservation behind.
function trial(ctx, fn) { const before = new Map([...ctx.need].map(([k, x]) => [k, { ...x }])), r = fn(); if (!r) ctx.need = before; return r; }

/* VL02N: { vbeln, pick, pack (into handling units), post, budat, delete, misread (the serial number of another piece was read), lifsk, faksk, traid (lorry), bolnr (consignment note), items: [{ posnr, menge }] picked quantities when they differ } */
export function change(ctx, p) {
  const { db } = ctx, h = get(db, 'LIKP', { VBELN: p.vbeln }) || ctx.error('VL', '559', `Delivery ${p.vbeln} does not exist`), back = h.VBTYP === 'T', u = get(db, 'VBUK', { VBELN: p.vbeln }); let items = db.select('LIPS', { VBELN: p.vbeln }, { order: 'POSNR' }); if (u.WBSTK === 'C' && (p.pick || p.post || p.delete)) ctx.error('VL', '602', `Goods issue for delivery ${p.vbeln} has already been posted`);
  if (p.lifsk !== undefined) ctx.updateLogged('LIEFERUNG', p.vbeln, 'LIKP', { VBELN: p.vbeln }, { LIFSK: p.lifsk }); if (p.faksk !== undefined) ctx.updateLogged('LIEFERUNG', p.vbeln, 'LIKP', { VBELN: p.vbeln }, { FAKSK: p.faksk });
  if (p.traid || p.bolnr) db.update('LIKP', { VBELN: p.vbeln }, { TRATY: '0005', TRAID: p.traid || '', BOLNR: p.bolnr || '', ...(OWN(db) && { ZZVEHNO: (p.traid || '').slice(0, 12), ZZLRNO: (p.bolnr || '').slice(0, 15) }) });
  const orderItem = l => get(db, 'VBAP', { VBELN: l.VGBEL, POSNR: l.VGPOS }), resend = (l, base) => { const o = orderItem(l), umv = o.UMVKZ / o.UMVKN; if (!back) { need(ctx, l.MATNR, l.WERKS, 'd', -base); need(ctx, l.MATNR, l.WERKS, 'o', base); } itemSent(ctx, o, r3(sentOf(db, o.VBELN, o.POSNR) / umv)); orderStatus(ctx, o.VBELN); touched.add(o.VBELN); }, touched = new Set(), again = () => { if (!back) for (const o of touched) requirements(ctx, get(db, 'VBAK', { VBELN: o }, 'VBELN', 'VBTYP', 'AUART', 'KUNNR')); };
  if (p.delete) {
    for (const l of items) { db.delete('VBFA', { VBELV: l.VGBEL, POSNV: l.VGPOS, VBELN: p.vbeln }); resend(l, l.LGMNG); } for (const t of ['VBPA', 'VBUP', 'LIPS', 'VBUK', 'LIKP']) db.delete(t, { VBELN: p.vbeln }); for (const l of items) db.delete('VLPMA', { MATNR: l.MATNR, VSTEL: h.VSTEL, LFDAT: h.LFDAT, VKORG: h.VKORG, LFART: h.LFART, KUNNR: h.KUNNR, KUNAG: h.KUNAG, ERNAM: l.ERNAM, VBELN: p.vbeln }); db.delete('NAST', { KAPPL: 'V2', OBJKY: p.vbeln });
    db.delete('VBBE', { VBELN: p.vbeln }); again(); ctx.changeDoc('LIEFERUNG', p.vbeln, [{ tab: 'LIKP', key: db.mandt + p.vbeln, field: 'KEY', old: '', new: '', ind: 'D' }]); follow(ctx, p.vbeln, HU.deleted); return { vbeln: p.vbeln, deleted: true };
  }
  if (h.LIFSK && p.post) ctx.error('VL', '367', `Delivery ${p.vbeln} is blocked: ${h.LIFSK}`);
  let picked = false; if (p.pick && !back) {
    for (const l of items) {
      const q = p.items?.find(i => i.posnr === l.POSNR)?.menge ?? l.LFIMG, umv = l.UMVKZ / l.UMVKN, base = r3(q * umv), less = r3(l.LGMNG - base), place = stockFor(db, l, l.VGBEL, l.VGPOS).find(s => s.LABST >= base) || ctx.error('VL', '602', `Stock of material ${l.MATNR} is not sufficient for picking ${base} ${l.MEINS}`);
      if (q <= 0 || q > l.LFIMG) ctx.error('VL', '019', 'Picked quantity is larger than the quantity to be delivered'); if (less) { ctx.updateLogged('LIEFERUNG', p.vbeln, 'LIPS', { VBELN: p.vbeln, POSNR: l.POSNR }, { LFIMG: q }); db.update('VBFA', { VBELV: l.VGBEL, POSNV: l.VGPOS, VBELN: p.vbeln, POSNN: l.POSNR }, { RFMNG: base }); resend(l, less); }
      Object.assign(l, { LFIMG: q, LGMNG: base, LGORT: place.LGORT }); if (!p.post) db.update('LIPS', { VBELN: p.vbeln, POSNR: l.POSNR }, { LFIMG: q, LGMNG: base, LGORT: place.LGORT });
    }
    if (!p.post) { db.update('VBUP', { VBELN: p.vbeln }, { KOSTA: 'C' }); db.update('VBUK', { VBELN: p.vbeln }, { KOSTK: 'C' }); db.update('LIKP', { VBELN: p.vbeln }, { KODAT: ctx.date, KOUHR: ctx.time }); if (touched.size) for (const l of items) db.update('VBBE', { VBELN: p.vbeln, POSNR: l.POSNR }, { OMENG: l.LGMNG, VMENG: l.LGMNG }); } again(); u.KOSTK = 'C'; picked = true; if (p.pack) pack(ctx, h, items);
  }
  if (!p.post) return { vbeln: p.vbeln }; if (!back && u.KOSTK !== 'C') ctx.error('VL', '609', `Delivery ${p.vbeln} has not yet been picked`);
  if (!back) db.delete('VBBE', { VBELN: p.vbeln }); ctx.misread = p.misread; const budat = p.budat || ctx.date, doc = goodsMovement(ctx, { bwart: back ? '651' : '601', budat, bldat: ctx.date, xblnr: p.vbeln, vgart: 'WL', blart: 'WL', items: items.map(l => ({ ...(own(l) && { bwart: l.BWART, sobkz: 'E', vbeln: l.VGBEL, posnr: l.VGPOS }), matnr: l.MATNR, werks: l.WERKS, lgort: l.LGORT, menge: l.LGMNG, VBELN_IM: p.vbeln, VBELP_IM: l.POSNR, KUNNR: h.KUNNR, KZBEW: 'L', ...(l.VRKME !== l.MEINS && { ERFMG: l.LFIMG, ERFME: l.VRKME }) })) });
  const all = new Map(db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr }, { fields: ['ZEILE', 'DMBTR', 'MENGE'] }).map(x => [x.ZEILE, x])); items.forEach((l, i) => {
    const lines = doc.lines[i], segs = lines.map(z => all.get(z)), cost = r2(sum(segs, s => s.DMBTR)); db.update('LIPS', { VBELN: p.vbeln, POSNR: l.POSNR }, { WAVWR: cost, ...(picked && { LFIMG: l.LFIMG, LGMNG: l.LGMNG, LGORT: l.LGORT }) }); if (!back) need(ctx, l.MATNR, l.WERKS, 'd', -l.LGMNG);
    const from = l.VGTYP; lines.forEach((z, j) => { const x = { n: doc.mblnr, pn: pos(z), to: 'R', q: segs[j].MENGE, meins: l.MEINS, value: segs[j].DMBTR, waers: 'INR', matnr: l.MATNR, bwart: l.BWART, mjahr: doc.mjahr }; flow(ctx, { v: p.vbeln, pv: l.POSNR, from: h.VBTYP, ...x }); flow(ctx, { v: l.VGBEL, pv: l.VGPOS, from, stufe: 1, ...x }); });
  });
  for (const bills of new Set(items.map(l => l.FKREL === 'A'))) db.update('VBUP', { VBELN: p.vbeln, ...(items.some(l => (l.FKREL === 'A') !== bills) && { POSNR: items.filter(l => (l.FKREL === 'A') === bills).map(l => l.POSNR) }) }, { WBSTA: 'C', GBSTA: bills ? 'B' : 'C', ...(picked && { KOSTA: 'C' }) });
  db.update('LIKP', { VBELN: p.vbeln }, { ...(picked && { KODAT: ctx.date, KOUHR: ctx.time }), WADAT_IST: budat, FKDAT: budat, AENAM: ctx.user, AEDAT: ctx.date }); db.update('VBUK', { VBELN: p.vbeln }, { ...(picked && { KOSTK: 'C' }), WBSTK: 'C', GBSTK: u.FKSTK ? 'B' : 'C' });
  db.update('NAST', { KAPPL: 'V2', OBJKY: p.vbeln, VSTAT: '0' }, { VSTAT: '1', DATVR: ctx.date, UHRVR: ctx.time }); follow(ctx, p.vbeln, HU.gone); return { vbeln: p.vbeln, mblnr: doc.mblnr, mjahr: doc.mjahr };
}
/* VL09: takes the goods issue back, before the invoice: { vbeln, budat } */
export function reverse(ctx, p) {
  const { db } = ctx, h = get(db, 'LIKP', { VBELN: p.vbeln }) || ctx.error('VL', '559', `Delivery ${p.vbeln} does not exist`), u = get(db, 'VBUK', { VBELN: p.vbeln }); if (u.WBSTK !== 'C') ctx.error('VF', '066', `No goods issue has been posted for delivery ${p.vbeln}`); if (['B', 'C'].includes(u.FKSTK)) ctx.error('VL', '186', `Delivery ${p.vbeln} is already invoiced`);
  const back = h.VBTYP === 'T', items = db.select('LIPS', { VBELN: p.vbeln }, { order: 'POSNR' }), issues = following(db, p.vbeln, '', 'R'), last = issues.map(f => f.MJAHR + f.VBELN).sort().at(-1), rows = issues.filter(f => f.MJAHR + f.VBELN === last) /* the older ones were taken back before */, bwart = back ? '652' : '602';
  const doc = goodsMovement(ctx, { bwart, budat: p.budat || ctx.date, bldat: ctx.date, xblnr: p.vbeln, vgart: 'WL', blart: 'WL', items: rows.map(f => ({ ...(f.BWART === '653' && { bwart: '654' }), smbln: f.VBELN, sjahr: f.MJAHR, smblp: f.POSNN.slice(2), VBELN_IM: p.vbeln, VBELP_IM: f.POSNV, KUNNR: h.KUNNR, KZBEW: 'L' })) });
  rows.forEach((f, i) => { const l = items.find(x => x.POSNR === f.POSNV); for (const [v, pv, from, stufe] of [[p.vbeln, l.POSNR, h.VBTYP, 0], [l.VGBEL, l.VGPOS, l.VGTYP, 1]]) flow(ctx, { v, pv, n: doc.mblnr, pn: pos(doc.lines[i][0]), from, to: 'h', q: f.RFMNG, meins: f.MEINS, value: f.RFWRT, waers: f.WAERS, matnr: f.MATNR, sign: '-', bwart, mjahr: doc.mjahr, stufe }); db.update('VBUP', { VBELN: p.vbeln, POSNR: l.POSNR }, { WBSTA: 'A', GBSTA: 'A' }); });
  if (!back) for (const l of items) { need(ctx, l.MATNR, l.WERKS, 'd', l.LGMNG); inDelivery(ctx, { ...h, KUNNR: h.KUNAG }, l); } db.update('VBUK', { VBELN: p.vbeln }, { WBSTK: 'A', GBSTK: 'A' }); db.update('LIKP', { VBELN: p.vbeln }, { WADAT_IST: '', AENAM: ctx.user, AEDAT: ctx.date }); follow(ctx, p.vbeln, HU.packed); return doc;
}
export const handlers = { VL01N: tx(single), VL10A: tx(collective), VL02N: tx(change), VL09: tx(reverse) };
