// Production orders: create (CO01, CO40), change, release and complete (CO02, CO05N, COHV), goods issue and receipt, confirmations (CO11N, CO15, CO13).
import { r2, r3, pad, sum, addDays } from '../../core/util.js';
import { goodsMovement } from '../../modules/mm-inventory.js';
import { costTotals } from '../../modules/fi-post.js';
import { coPost, status, isStatus, orderObject, activityObject } from '../co.js';
import { KSTAR, KOKRS, STATUS as S, ACTIVITIES, OVERHEAD, SUPPORT, COSTED } from './settings.js';
import { explode, routing, versionFor, versions, need, kind, activityPrice, centreByName } from './structure.js';
import { openLot } from './quality.js';
import { configOf } from './mto.js';
import { schedule, finishOf, workday, require, release, kept, load, splits, dropPlanned } from './shop.js';

export const opObject = (aufpl, aplzl) => 'OV' + pad(aufpl, 10) + pad(aplzl, 8);
const CONF = 'RUECK';
// Only the fields that are needed: these tables are wide.
export function order(ctx, aufnr) { const a = ctx.db.select('AUFK', { AUFNR: aufnr }, { fields: ['AUFNR', 'AUART', 'AUTYP', 'OBJNR', 'WERKS'] })[0]; if (!a || a.AUTYP !== '10') ctx.error('CO', '017', `Order ${aufnr} not found (check entry)`); return a; }
const operations = (ctx, aufpl) => ctx.db.select('AFVC', { AUFPL: aufpl }, { order: 'APLZL', fields: ['AUFPL', 'APLZL', 'VORNR', 'STEUS', 'ARBID', 'LTXA1', 'RUECK', 'RMZHL', 'OBJNR'] });
const COST_CENTRE_OF = new Map(), kostl = (db, arbid) => { let k = COST_CENTRE_OF.get(arbid); if (!k) COST_CENTRE_OF.set(arbid, k = db.one('CRCO', { OBJTY: 'A', OBJID: arbid }).KOSTL); return k; };

/* p: matnr, werks, menge, gstrp and gltrp (start and finish), auart PP01, plnum (from a planned order), verid, text, vbeln and posnr (made for this sales order item).
   items: other components than in the BOM, [{ matnr, menge }]. ops: other operations, [{ arbpl, text, mach, labour, setup }] in minutes. Both for rework orders. */
export function createOrder(ctx, p) {
  const { db } = ctx, auart = p.auart || 'PP01', type = db.one('T003O', { AUART: auart }), par = db.one('T399X', { WERKS: p.werks || '1010', AUART: auart }); if (!type || !par) ctx.error('CO', '490', `Order type-dependent parameters are missing for order type ${auart} in plant ${par?.WERKS || p.werks || '1010'}`);
  const werks = p.werks || '1010', menge = r3(p.menge), pl = p.plnum ? db.one('PLAF', { PLNUM: p.plnum }) : null, matnr = p.matnr || pl?.MATNR, mc = matnr && db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['DISPO', 'FEVOR', 'LGPRO', 'PRCTR', 'BESKZ', 'LVORM', 'WEBAZ', 'UEETO', 'UNETO', 'INSMK'] })[0], k = matnr && kind(db, matnr, werks);
  if (!mc) ctx.error('M3', '351', `Material ${matnr} not maintained in plant ${werks}`); if (mc.LVORM) ctx.error('M7', '127', `Material ${matnr} is flagged for deletion`); if (!(menge > 0)) ctx.error('CO', '036', 'Enter order quantity'); if (mc.BESKZ === 'F') ctx.error('CO', '046', `Material ${matnr} cannot be produced in-house`);
  const owner = p.vbeln ? { vbeln: p.vbeln, posnr: pad(p.posnr, 6) } : pl?.SOBKZ === 'E' ? { vbeln: pl.KDAUF, posnr: pl.KDPOS } : null, sold = owner && (db.select('VBAP', { VBELN: owner.vbeln, POSNR: owner.posnr }, { fields: ['MATNR', 'CUOBJ', 'ABGRU'] })[0] || ctx.error('V1', '331', `Item ${owner.posnr} does not exist`)), config = owner ? configOf(db, owner) : null, mine = owner ? { SOBKZ: 'E', KDAUF: owner.vbeln, KDPOS: owner.posnr, KZBWS: 'M', KNTTP: 'M' } : {};
  if (owner && (sold.MATNR !== matnr || sold.ABGRU)) ctx.error('CO', '644', `Material no. ${matnr} of sales order not same as material number entered`); if (k.MTART === 'KMAT' && !config) ctx.error('CO', '527', 'Enter sales order item');
  const gstrp = p.gstrp || ctx.date, rework = !!p.ops, v = rework ? null : versionFor(db, matnr, werks, menge, gstrp) || versions(db, matnr, werks)[0], b = p.items ? null : explode(db, { matnr, werks, date: gstrp, stlal: v?.STLAL || '01', config, owner }); if (!b && !p.items) ctx.error('CO', '524', `No BOM exists for material ${matnr} plant ${werks}`);
  const route = rework ? { parts: new Map(), ops: p.ops.map((o, i) => { const c = centreByName(db, o.arbpl, werks); return { VORNR: pad((i + 1) * 10, 4), STEUS: 'PP01', ARBID: c.id, LTXA1: o.text, VGW01: o.setup || 0, VGW02: o.mach || 0, VGW03: o.labour || 0, centre: c, PLNKN: 0, ZAEHL: 0 }; }) } : routing(db, v?.PLNNR, v?.ALNAL, config && { matnr, config });
  const gltrp = p.gltrp || finishOf(route.ops, menge, gstrp), [early, spare, FREIZ] = ['VORGZ', 'SICHZ', 'FREIZ'].map(f => +(db.one('T436A', { WERKS: werks, FHORI: '000' })?.[f] || 0)), roomy = schedule(route.ops, menge, workday(gstrp, early), workday(gltrp, -spare)), float = roomy.at(-1)?.to <= gltrp, due = float ? roomy : schedule(route.ops, menge, gstrp, gltrp); // without a finish date it follows from the routing. The floats (T436A) go first when time is short
  const aufnr = ctx.number('AUFTRAG', type.NUMKR, { len: 12 }), objnr = orderObject(aufnr), aufpl = ctx.number('AUFPL', '01'), rsnum = ctx.number('RESB', '01'), { gjahr, monat } = ctx.fiscal('1000', gstrp), head = ctx.number(CONF, '01');
  db.insert('AUFK', { AUFNR: aufnr, AUART: auart, AUTYP: type.AUTYP, ERNAM: ctx.user, ERDAT: ctx.date, ERFZEIT: ctx.time, KTEXT: (p.text || k.text).slice(0, 40), BUKRS: '1000', WERKS: werks, KOKRS, WAERS: 'INR', OBJNR: objnr, PRCTR: mc.PRCTR, KALSM: COSTED.kalsm, ABGSL: par.ABGSL, AWSLS: par.AWSLS, PHAS0: 'X', PDAT1: gstrp, SCOPE: 'PR', KVEWE: 'A', KAPPL: 'KA', ...(owner && { KDAUF: owner.vbeln, KDPOS: owner.posnr }) });
  db.insert('AFKO', { AUFNR: aufnr, GLTRP: gltrp, GSTRP: gstrp, GLTRS: due.at(-1)?.to || gltrp, GLUZS: due.at(-1)?.until || '220000', GSTRS: due[0]?.from || gstrp, GSUZS: '060000', FTRMS: gstrp, RSNUM: rsnum, GAMNG: menge, GMEIN: k.MEINS, PLNBEZ: matnr, ...(route.ops.length && !rework && { PLNTY: 'N', PLNNR: v.PLNNR, PLNAL: v.ALNAL, PLNAW: 'P', PVERW: '1', PLAUF: gstrp, PLSVB: 99999999, PLNME: k.MEINS, PDATV: '20140501' }), AUFLD: ctx.date, ...(owner && { CUOBJ: sold.CUOBJ }), ...(b && { STLTY: b.stlty || 'M', STLBEZ: matnr, STLST: '01', STLNR: b.stlnr, STLAL: b.stlal, STLAN: '1', SDATV: gstrp, SBMNG: 1, SBMEH: k.MEINS }), DISPO: mc.DISPO, FEVOR: mc.FEVOR, AUFPL: aufpl, FHORI: '000', FREIZ, ...(float && { VORGZ: early, SICHZ: spare }), TERKZ: '2', KLVARP: par.KLVARP, KLVARI: par.KLVARI, RUECK: head, CHSCH: '', NAUTERM: 'X' });
  db.insert('AFPO', { AUFNR: aufnr, POSNR: 1, PLNUM: p.plnum, STRMP: gstrp, ETRMP: gltrp, BESKZ: 'E', PSMNG: menge, AMEIN: k.MEINS, MEINS: k.MEINS, MATNR: matnr, PWERK: werks, DWERK: werks, LGORT: mc.LGPRO || '0001', UMREZ: 1, UMREN: 1, UEBTO: mc.UEETO || 10, UNTTO: mc.UNETO || 0, INSMK: mc.INSMK, WEPOS: 'X', WEBAZ: mc.WEBAZ, VERID: v?.VERID, DAUTY: '10', DAUAT: auart, DGLTP: gltrp, DGLTS: gltrp, KZAVC: '', KZBWS: '', TPAUF: pl ? 'X' : '', ...mine, ...(owner && { CUOBJ: sold.CUOBJ, UEBTO: 0 }) });
  db.insert('AFFL', { AUFPL: aufpl, APLZL: 1, PLNTY: route.ops.length && !rework ? 'N' : '', PLNNR: rework ? '' : v?.PLNNR, PLNAL: rework ? '' : v?.ALNAL, PLNFL: '000000', LOSBS: 99999999 });
  const plan = new Map(), cost = (t, kstar, v, q = 0, from = '') => { const x = plan.get(t + kstar + from) || { t, kstar, from, v: 0, q: 0 }; x.v += v; x.q += q; plan.set(t + kstar + from, x); }; let base = 0, activity = 0;
  const at = new Map(); route.ops.forEach((o, i) => {
    const { from, at: t0, to, until } = due[i], key = { AUFPL: aufpl, APLZL: i + 1 }; at.set(o.PLNKN, i);
    db.insert('AFVC', { ...key, PLNFL: '000000', PLNKN: o.PLNKN, ...(rework ? {} : { PLNAL: v.ALNAL, PLNTY: 'N', PLNNR: v.PLNNR, ZAEHL: o.ZAEHL }), VORNR: o.VORNR, STEUS: o.STEUS, ARBID: o.ARBID, WERKS: werks, LTXA1: o.LTXA1, VGWTS: 'SAP1', LAR01: 'SETUP', LAR02: 'MACH', LAR03: 'LABOUR', BUKRS: '1000', RUECK: ctx.number(CONF, '01'), OBJNR: opObject(aufpl, i + 1), PRCTR: mc.PRCTR, ANZZL: 1, SPMUS: o.SPMUS, SPLIM: o.SPLIM || 1, SPANZ: splits(o, load(o, menge)), KALID: 'IN' });
    db.insert('AFVV', { ...key, MEINH: k.MEINS, UMREN: 1, UMREZ: 1, BMSCH: 1, VGE01: 'MIN', VGW01: o.VGW01, VGE02: 'MIN', VGW02: o.VGW02, VGE03: 'MIN', VGW03: o.VGW03, MGVRG: menge, FSAVD: from, FSAVZ: t0, FSEDD: to, FSEDZ: until, SSAVD: from, SSAVZ: t0, SSEDD: to, SSEDZ: until, NTANF: from, NTANZ: t0, NTEND: to, NTENZ: until, ILE01: 'MIN', ILE02: 'MIN', ILE03: 'MIN' });
    ACTIVITIES.forEach((l, j) => { const h = r3(o['VGW0' + (j + 1)] * (j ? menge : 1) / 60), y = h * activityPrice(db, o.centre.kostl, l, gjahr, monat); if (h) { cost('COSS', KSTAR[l], y, h, activityObject(o.centre.kostl, l)); activity += y; } });
  });
  const list = p.items ? p.items.map((x, i) => ({ matnr: x.matnr, q: x.menge, unit: kind(db, x.matnr, werks).MEINS, type: kind(db, x.matnr, werks).MTART, posnr: pad((i + 1) * 10, 4), ausch: 0 })) : b.parts.map(x => ({ ...x, q: need(x, menge) }));
  list.forEach((x, i) => {
    const op = Math.min(route.parts.has(x.node) ? at.get(route.parts.get(x.node)) ?? 0 : 0, Math.max(0, route.ops.length - 1)), m = db.select('MBEW', { MATNR: x.matnr, BWKEY: werks, BWTAR: '' }, { fields: ['VPRSV', 'STPRS', 'VERPR', 'PEINH'] })[0], price = m ? (m.VPRSV === 'S' ? m.STPRS : m.VERPR) / (m.PEINH || 1) : 0, by = x.q < 0, q = Math.abs(x.q); // by: a by-product, received with 531 and credited to the order
    db.insert('RESB', { RSNUM: rsnum, RSPOS: i + 1, BDART: 'AR', MATNR: x.matnr, WERKS: werks, LGORT: x.bulk ? '' : '0001', BDTER: due[op]?.from || gstrp, BDMNG: q, MEINS: x.unit, SHKZG: by ? 'S' : 'H', WAERS: 'INR', ERFMG: q, ERFME: x.unit, NOMNG: q, AUFNR: aufnr, AFPOS: 1, BAUGR: x.below || matnr, BWART: by ? '531' : '261', POSTP: 'L', POSNR: x.posnr, ...(x.node && { STLTY: x.stlty || 'M', STLNR: x.stlnr, STLKN: x.node, STPOZ: x.item, STLAL: '01' }), AUSCH: x.ausch, SCHGT: x.bulk ? 'X' : '', RGEKZ: mc && k.RGEKZ && !x.bulk && !by ? 'X' : '', SANKA: x.bulk ? '' : 'X', KZVBR: 'V', KNTTP: '', ...(x.own && mine), AUFPL: aufpl, PLNFL: '000000', APLZL: op + 1, VORNR: route.ops[op]?.VORNR || '0010', OBJNR: 'OK' + pad(rsnum, 10) + pad(i + 1, 4), GPREIS: r2(price), PEINH: 1, EKGRP: '' });
    if (by) cost('COSP', KSTAR.output, -q * price); else if (!x.bulk) { const y = x.q * price; cost('COSP', x.type === 'HALB' || x.type === 'FERT' ? KSTAR.semiUse : x.type === 'VERP' ? KSTAR.packUse : KSTAR.rawUse, y); if (x.type !== 'HALB' && x.type !== 'FERT') base += y; }
  });
  // Planned cost (value type 01) and the settlement rule: everything to the material
  if (base) cost('COSS', KSTAR.materialOverhead, base * OVERHEAD.material / 100, 0, 'KS10000000101600'); if (activity) cost('COSS', KSTAR.productionOverhead, activity * OVERHEAD.production / 100, 0, 'KS1000' + SUPPORT[0][0]);
  for (const x of plan.values()) { const y = r2(x.v); costTotals(ctx, x.t, { OBJNR: objnr, GJAHR: gjahr, WRTTP: '01', KSTAR: x.kstar, VRGNG: 'KKP1', ...(x.t === 'COSS' && { PAROB: x.from }), BEKNZ: y < 0 ? 'H' : 'S', TWAER: 'INR' }, pad(monat, 3), { WTG: y, WOG: y, WKG: y, ...(x.q && { MEG: r3(x.q) }) }); }
  db.insert('COBRA', { OBJNR: objnr, ERNAM: ctx.user, ERDAT: ctx.date, KTEXT: k.text.slice(0, 40), ABSCH: '', URSCH: 'A1', APROF: 'FERT' }); db.insert('COBRB', { OBJNR: objnr, BUREG: 0, LFDNR: 1, PERBZ: 'GES', PROZS: 100, AVORG: 'KOAO', KONTY: 'MA', KOKRS, WERKS: werks, BUKRS: '1000', MATNR: matnr, POSNR: 1, ...(owner && { KDAUF: owner.vbeln, KDPOS: owner.posnr }) });
  if (kept(db) && route.ops.length) require(ctx, { aufpl, objnr, start: gstrp, finish: gltrp }, route.ops.map((o, i) => ({ ...o, ...due[i], APLZL: i + 1, lot: menge, open: menge })));
  db.insert('RKPF', { RSNUM: rsnum, KZVER: 'F', XCALE: '', RSDAT: gstrp, USNAM: ctx.user, BWART: '261', AUFNR: aufnr, KOKRS });
  status(ctx, objnr, [S.CRTD, S.PRC, S.SETC]); if (pl) { db.delete('PLAF', { PLNUM: p.plnum }); dropPlanned(db, p.plnum); }
  return { aufnr, aufpl, rsnum, ...(owner && { owner }), ops: route.ops.length, matnr, menge, route: route.ops, due };
}
const CO01 = (ctx, p) => createOrder(ctx, p);
// From a planned order, with its quantity and dates.
function CO40(ctx, p) { const l = ctx.db.one('PLAF', { PLNUM: p.plnum }); if (!l) ctx.error('61', '003', `Planned order ${p.plnum} does not exist`); return createOrder(ctx, { matnr: l.MATNR, werks: l.PLWRK, menge: l.GSMNG, gstrp: l.PSTTR < ctx.date ? ctx.date : l.PSTTR, ...p }); }

// Several planned orders at once. One that fails stops the run, as each is saved with the others.
const CO41 = (ctx, p) => p.list.map(x => { const o = CO40(ctx, x); return { ...o, plnum: x.plnum }; });

// Where the free stock of a component lies: the common stock, or what is kept for the order item.
const places = (db, b) => b.SOBKZ === 'E' ? db.select('MSKA', { MATNR: b.MATNR, WERKS: b.WERKS, SOBKZ: 'E', VBELN: b.KDAUF, POSNR: b.KDPOS, KALAB: { op: '>', v: 0 } }, { order: 'KALAB DESC', fields: ['LGORT', 'KALAB'] }).map(x => ({ LGORT: x.LGORT, LABST: x.KALAB })) : db.select('MARD', { MATNR: b.MATNR, WERKS: b.WERKS, LABST: { op: '>', v: 0 } }, { order: 'LABST DESC', fields: ['LGORT', 'LABST'] });
// Components without enough stock for what is still open. Bulk material is not checked.
export function missing(ctx, rsnum) {
  const { db } = ctx, out = []; for (const b of db.select('RESB', { RSNUM: rsnum, KZEAR: '', XLOEK: '', SCHGT: '', SHKZG: 'H' }, { fields: ['RSPOS', 'MATNR', 'WERKS', 'BDMNG', 'ENMNG', 'SOBKZ', 'KDAUF', 'KDPOS'] })) { const have = sum(places(db, b), x => x.LABST), open = r3(b.BDMNG - b.ENMNG); if (have < open) out.push({ rspos: b.RSPOS, matnr: b.MATNR, open, have }); } return out;
}
// p: aufnr and one or more of release, print, teco, close, delete, menge, gltrp
export function changeOrder(ctx, p) {
  const { db } = ctx, a = order(ctx, p.aufnr), o = a.OBJNR, is = s => isStatus(db, o, s), key = { AUFNR: a.AUFNR }, h = db.select('AFKO', key, { fields: ['RSNUM', 'GAMNG', 'AUFPL', 'PLNBEZ', 'PLNNR', 'PLNAL'] })[0]; let short = [];
  if (is(S.CLSD)) ctx.error('RU', '494', `Order ${a.AUFNR} is closed`);
  if (p.menge) { if (is(S.TECO)) ctx.error('BS', '013', `System status TECO is active (ORD ${a.AUFNR})`); const f = p.menge / h.GAMNG; db.update('AFKO', key, { GAMNG: p.menge }); db.update('AFPO', key, { PSMNG: p.menge }); for (const v of operations(ctx, h.AUFPL)) { db.update('AFVV', { AUFPL: v.AUFPL, APLZL: v.APLZL }, { MGVRG: p.menge }); if (kept(db)) { const b = db.one('KBED', { AUFPL: v.AUFPL, APLZL: v.APLZL }); if (b) db.update('KBED', { BEDID: b.BEDID, BEDZL: b.BEDZL }, { MGVRG: p.menge, KBEASOLL: Math.round(b.KBEASOLL * f * 10) / 10, KBEAREST: Math.round(b.KBEAREST * f * 10) / 10 }); } }
    for (const b of db.select('RESB', { RSNUM: h.RSNUM }, { fields: ['RSNUM', 'RSPOS', 'BDMNG', 'ENMNG', 'MEINS'] })) { const n = b.MEINS === 'EA' ? Math.ceil(b.BDMNG * f - 1e-6) : r3(b.BDMNG * f); db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS }, { BDMNG: n, ERFMG: n, KZEAR: b.ENMNG >= n ? 'X' : '' }); } }
  if (p.menge) for (const t of ['COSP', 'COSS']) for (const x of db.select(t, { OBJNR: o, WRTTP: '01' })) { // the planned costs follow the new quantity
    const set = {}; for (const [k, v] of Object.entries(x)) if (v && /^(WTG|WOG|WKG|MEG)\d/.test(k)) set[k] = (k[0] === 'M' ? r3 : r2)(v * p.menge / h.GAMNG); if (Object.keys(set).length) db.update(t, Object.fromEntries(db.table(t).keys.map(k => [k, x[k]])), set); }
  // The order is read again after a change of the BOM: { from, to, menge for one piece }. Only a part of which nothing was taken yet can be replaced.
  if (p.exchange) {
    const x = p.exchange, b = db.select('RESB', { RSNUM: h.RSNUM, MATNR: x.from, XLOEK: '', SHKZG: 'H' })[0]; if (!b || b.ENMNG) ctx.error('CO', '663', `Components have been issued for order ${a.AUFNR}`); const n = pad(db.count('RESB', { RSNUM: h.RSNUM }) + 1, 4), k = kind(db, x.to, a.WERKS), v = db.one('MBEW', { MATNR: x.to, BWKEY: a.WERKS, BWTAR: '' }), q = need({ menge: x.menge, unit: k.MEINS }, h.GAMNG);
    db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS, RSART: b.RSART }, { XLOEK: 'X' }); db.insert('RESB', { ...b, RSPOS: n, MATNR: x.to, BDMNG: q, ERFMG: q, NOMNG: q, MEINS: k.MEINS, ERFME: k.MEINS, STLKN: x.node || b.STLKN, STPOZ: x.node || b.STPOZ, OBJNR: 'OK' + pad(b.RSNUM, 10) + n, GPREIS: r2((v.VPRSV === 'S' ? v.STPRS : v.VERPR) / (v.PEINH || 1)), XFEHL: '', AENNR: x.aennr }); db.update('AUFK', key, { AENAM: ctx.user, AEDAT: ctx.date });
  }
  if (p.gltrp) { db.update('AFKO', key, { GLTRP: p.gltrp, GLTRS: p.gltrp }); db.update('AFPO', key, { ETRMP: p.gltrp, DGLTP: p.gltrp }); }
  if (p.release) {
    if (is(S.REL)) ctx.error('CO', '086', 'Order is already released'); short = missing(ctx, h.RSNUM); if (short.length && !p.force) ctx.error('CO', '281', `Order ${a.AUFNR} has missing parts`);
    db.update('AUFK', key, { PHAS1: 'X', PHAS0: '', IDAT1: ctx.date, AENAM: ctx.user, AEDAT: ctx.date }); db.update('AFKO', key, { FTRMI: ctx.date }); status(ctx, o, [S.REL, S.MACM], [S.CRTD]); if (p.print) status(ctx, o, [S.PRT]); db.update('RESB', { RSNUM: h.RSNUM }, { XWAOK: 'X' }); for (const m of short) db.update('RESB', { RSNUM: h.RSNUM, RSPOS: m.rspos }, { XFEHL: 'X' });
    for (const v of operations(ctx, h.AUFPL)) status(ctx, v.OBJNR, [S.REL]);
    if (a.AUART === 'PP01') openLot(ctx, { art: '03', aufnr: a.AUFNR, matnr: h.PLNBEZ, werks: a.WERKS, menge: h.GAMNG, plnnr: h.PLNNR, plnal: h.PLNAL, aufpl: h.AUFPL });
  }
  if (p.teco) { if (!is(S.REL)) ctx.error('RU', '125', `Order ${a.AUFNR} is not released`); db.update('AUFK', key, { PHAS2: 'X', PHAS1: '', IDAT2: ctx.date, AENAM: ctx.user, AEDAT: ctx.date }); status(ctx, o, [S.TECO], [S.MACM]); release(db, h.AUFPL); db.update('RESB', { RSNUM: h.RSNUM, KZEAR: '' }, { XLOEK: 'X' }); db.update('AFPO', key, { DNREL: 'X' }); }
  if (p.close) { if (!is(S.TECO)) ctx.error('BS', '007', `"Close" is not allowed (ORD ${a.AUFNR})`); db.update('AUFK', key, { PHAS3: 'X', PHAS2: '', IDAT3: ctx.date, AENAM: ctx.user, AEDAT: ctx.date }); status(ctx, o, [S.CLSD], [S.TECO]); }
  if (p.delete) { db.update('AUFK', key, { LOEKZ: 'X', AENAM: ctx.user, AEDAT: ctx.date }); db.update('AFPO', key, { XLOEK: 'X', DNREL: 'X' }); db.update('RESB', { RSNUM: h.RSNUM, KZEAR: '' }, { XLOEK: 'X' }); status(ctx, o, [S.DLFL]); release(db, h.AUFPL); }
  return { aufnr: a.AUFNR, short };
}
const CO05N = (ctx, p) => (p.orders || [p.aufnr]).map(aufnr => changeOrder(ctx, { aufnr, release: true, print: p.print, force: p.force }));
// Mass processing: { orders, action: teco | close | delete }. Orders that don't allow it are left out.
function COHV(ctx, p) { let done = 0; for (const aufnr of p.orders) { const a = order(ctx, aufnr), ok = p.action === 'close' ? isStatus(ctx.db, a.OBJNR, S.TECO) : !isStatus(ctx.db, a.OBJNR, S.TECO) && !isStatus(ctx.db, a.OBJNR, S.CLSD); if (ok) { changeOrder(ctx, { aufnr, [p.action]: true }); done++; } } return { done }; }

// ---------- Goods movements for an order ----------
/* Takes the open components. items: [{ rspos, menge, lgort }] for other quantities. backflush: only those marked for it, for a share of the lot. Each quantity comes from the storage location that has it. */
export function withdraw(ctx, { aufnr, budat = ctx.date, items, backflush = false, share = 1, force = false }) {
  const { db } = ctx, a = order(ctx, aufnr), h = db.select('AFKO', { AUFNR: aufnr }, { fields: ['RSNUM'] })[0]; if (!isStatus(db, a.OBJNR, S.REL)) ctx.error('RU', '125', `Order ${aufnr} is not released`);
  const open = db.select('RESB', { RSNUM: h.RSNUM, XLOEK: '', SCHGT: '', SHKZG: 'H' }, { order: 'RSPOS', fields: ['RSNUM', 'RSPOS', 'RSART', 'MATNR', 'WERKS', 'MEINS', 'BDMNG', 'ENMNG', 'ENWRT', 'KZEAR', 'RGEKZ', 'AUFPL', 'APLZL', 'SOBKZ', 'KDAUF', 'KDPOS'] }).filter(b => items ? items.some(i => i.rspos === b.RSPOS) : !b.KZEAR && !!b.RGEKZ === backflush), lines = [], short = [];
  for (const b of open) {
    const given = items?.find(i => i.rspos === b.RSPOS); let left = given?.menge ?? (share < 1 ? Math.min(r3(b.BDMNG - b.ENMNG), b.MEINS === 'EA' ? Math.ceil(b.BDMNG * share) : r3(Math.ceil(b.BDMNG * share * 100) / 100)) : r3(b.BDMNG - b.ENMNG)); if (left <= 0) continue;
    for (const s of places(db, b)) { if (left <= 0) break; const n = Math.min(left, s.LABST); lines.push({ b, x: { matnr: b.MATNR, werks: b.WERKS, lgort: s.LGORT, menge: n, aufnr, ...(b.SOBKZ === 'E' && { sobkz: 'E', vbeln: b.KDAUF, posnr: b.KDPOS }), RSNUM: b.RSNUM, RSPOS: b.RSPOS, AUFPL: b.AUFPL, APLZL: b.APLZL, AUFPS: 1, KZEAR: '' } }); left = r3(left - n); }
    if (left > 0) short.push({ rspos: b.RSPOS, matnr: b.MATNR, open: left });
  }
  if (short.length && !force) ctx.error('M7', '021', `Deficit of SL Unrestricted-use ${short[0].open} : ${short[0].matnr} 1010`); if (!lines.length) return { short, mblnr: '' };
  const doc = goodsMovement(ctx, { bwart: '261', budat, bldat: budat, xblnr: '', items: lines.map(l => l.x) });
  const seg = db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr }, { order: 'ZEILE', fields: ['RSPOS', 'MENGE', 'DMBTR'] }), by = new Map(); for (const s of seg) { const t = by.get(s.RSPOS) || { q: 0, v: 0 }; t.q += s.MENGE; t.v += s.DMBTR; by.set(s.RSPOS, t); }
  for (const b of open) { const t = by.get(b.RSPOS); if (t) { const n = r3(b.ENMNG + t.q); db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS, RSART: b.RSART }, { ENMNG: n, ENWRT: r2(b.ENWRT + t.v), KZEAR: n >= b.BDMNG ? 'X' : '', XFEHL: '' }); } }
  status(ctx, a.OBJNR, [S.GMPS]); return { ...doc, short };
}
/* 531: by-products of the order go to the store and take their value off its costs. items: [{ rspos, menge }], else the planned quantity for share (received pieces / lot). */
function byproducts(ctx, { aufnr, budat = ctx.date, items, share = 1 }) {
  const { db } = ctx, a = order(ctx, aufnr), h = db.select('AFKO', { AUFNR: aufnr }, { fields: ['RSNUM'] })[0]; if (!isStatus(db, a.OBJNR, S.REL)) ctx.error('RU', '125', `Order ${aufnr} is not released`);
  const list = db.select('RESB', { RSNUM: h.RSNUM, XLOEK: '', SHKZG: 'S' }, { order: 'RSPOS' }).map(b => ({ b, n: items ? items.find(i => i.rspos === b.RSPOS)?.menge || 0 : r3(Math.round(b.BDMNG * share * 10) / 10) })).filter(x => x.n > 0); if (!list.length) return { mblnr: '' };
  const doc = goodsMovement(ctx, { bwart: '531', budat, bldat: budat, items: list.map(({ b, n }) => ({ matnr: b.MATNR, werks: b.WERKS, lgort: b.LGORT || '0001', menge: n, aufnr, RSNUM: b.RSNUM, RSPOS: b.RSPOS, AUFPL: b.AUFPL, APLZL: b.APLZL, AUFPS: 1 })) });
  for (const s of db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr }, { fields: ['RSPOS', 'MENGE', 'DMBTR'] })) { const { b } = list.find(x => x.b.RSPOS === s.RSPOS), n = r3(b.ENMNG + s.MENGE); db.update('RESB', { RSNUM: b.RSNUM, RSPOS: b.RSPOS, RSART: b.RSART }, { ENMNG: n, ENWRT: r2(b.ENWRT + s.DMBTR), KZEAR: n >= b.BDMNG ? 'X' : '' }); }
  status(ctx, a.OBJNR, [S.GMPS]); return doc;
}
const MB26 = (ctx, p) => p.byproducts ? byproducts(ctx, p) : p.cancel ? putBack(ctx, p) : withdraw(ctx, { ...p, force: p.force });
// 262: material goes back to the store, by reference to the first issue.
function putBack(ctx, { aufnr, items, budat = ctx.date }) {
  const { db } = ctx, h = db.one('AFKO', { AUFNR: aufnr }), doc = goodsMovement(ctx, { bwart: '262', budat, bldat: budat, items: items.map(i => ({ ...i, aufnr, RSNUM: h.RSNUM, RSPOS: i.rspos, AUFPL: h.AUFPL })) });
  for (const s of db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr }, { fields: ['RSPOS', 'MENGE', 'DMBTR'] })) { const b = db.one('RESB', { RSNUM: h.RSNUM, RSPOS: s.RSPOS }), n = r3(b.ENMNG - s.MENGE); db.update('RESB', { RSNUM: h.RSNUM, RSPOS: s.RSPOS }, { ENMNG: n, ENWRT: r2(b.ENWRT - s.DMBTR), KZEAR: n >= b.BDMNG ? 'X' : '' }); } return doc;
}
// Goods receipt for the order: 101, or 102 with cancel. Into inspection stock when the material wants that. final: nothing more will come.
function MIGO_GO(ctx, { aufnr, menge, budat = ctx.date, lgort, cancel, smbln, sjahr, final }) {
  const { db } = ctx, a = order(ctx, aufnr), key = { AUFNR: aufnr }, p = db.select('AFPO', key, { fields: ['MATNR', 'PWERK', 'LGORT', 'PSMNG', 'WEMNG', 'WEWRT', 'UEBTO', 'UEBTK', 'INSMK', 'MEINS', 'SOBKZ', 'KDAUF', 'KDPOS'] })[0], sg = cancel ? -1 : 1; if (!isStatus(db, a.OBJNR, S.REL)) ctx.error('RU', '125', `Order ${aufnr} is not released`); if (isStatus(db, a.OBJNR, S.TECO) && !cancel) ctx.error('BS', '013', `System status TECO is active (ORD ${aufnr})`);
  const total = r3(p.WEMNG + sg * menge), max = p.PSMNG * (1 + p.UEBTO / 100); if (total > max + 1e-9 && !p.UEBTK) ctx.error('M7', '022', `OR Ordered quantity exceeded by ${r3(total - max)} ${p.MEINS} : ${p.MATNR} ${p.PWERK}`); if (total < 0) ctx.error('M7', '021', `Deficit of PR Actual quantity ${-total} ${p.MEINS} : ${p.MATNR} ${p.PWERK}`);
  const inspect = p.INSMK === 'X' && a.AUART !== 'PP02', doc = goodsMovement(ctx, { bwart: cancel ? '102' : '101', budat, bldat: budat, items: [{ matnr: p.MATNR, werks: p.PWERK, lgort: lgort || p.LGORT, menge, aufnr, ...(p.SOBKZ === 'E' && { sobkz: 'E', vbeln: p.KDAUF, posnr: p.KDPOS }), insmk: inspect ? 'X' : '', smbln, sjahr, AUFPS: 1, ELIKZ: total >= p.PSMNG || final ? 'X' : '' }] }), s = db.select('MSEG', { MBLNR: doc.mblnr, MJAHR: doc.mjahr }, { limit: 1, fields: ['DMBTR'] })[0], done = total >= p.PSMNG || !!final;
  db.update('AFPO', { ...key, POSNR: 1 }, { WEMNG: total, WEWRT: r2(p.WEWRT + sg * s.DMBTR), ELIKZ: done ? 'X' : '', LTRMI: budat }); db.update('AFKO', key, { GETRI: budat });
  status(ctx, a.OBJNR, done ? [S.DLV, S.GMPS] : total ? [S.PDLV, S.GMPS] : [], done ? [S.PDLV] : [S.DLV]);
  const lot = inspect && !cancel ? openLot(ctx, { art: '04', aufnr, matnr: p.MATNR, werks: p.PWERK, menge, mblnr: doc.mblnr, mjahr: doc.mjahr, budat, lgort: lgort || p.LGORT, plnnr: db.select('AFKO', key, { fields: ['PLNNR'] })[0].PLNNR, insmk: 'X' }) : ''; return { ...doc, lot };
}

// ---------- Confirmations ----------
/* Confirms operations. p: aufnr, lmnga good pieces, xmnga scrap (with all operations at once it counts at the last one), rmnga rework, final, budat, vornr (one operation) or all of them (CO15), mins: [set-up, machine, labour] minutes or share: times the planned time,
   times: [{ from, at, to, until, pernr, crew, good, bad }] when the work was done and by whom, one entry for each operation, with its own quantities if they differ.
   The activities go to the order at the plan price of the year. Components marked for backflush are taken with the first operation confirmed. */
function confirm(ctx, p) {
  const { db } = ctx, a = order(ctx, p.aufnr), h = db.select('AFKO', { AUFNR: p.aufnr }, { fields: ['AUFPL', 'RSNUM', 'GAMNG', 'IGMNG', 'IASMG', 'RMNGA', 'GSTRI', 'RMZHL'] })[0], budat = p.budat || ctx.date, is = s => isStatus(db, a.OBJNR, s); if (!is(S.REL)) ctx.error('RU', '125', `Order ${p.aufnr} is not released`); if (is(S.TECO) || is(S.CLSD)) ctx.error('KO', '464', 'The order has been technically completed');
  const all = operations(ctx, h.AUFPL), ops = p.vornr ? all.filter(o => o.VORNR === p.vornr) : all, again = p.rmnga || 0, yieldOf = i => { const t = p.times?.[i], found = i === ops.length - 1; return { good: t?.good ?? (p.lmnga || 0) + (found ? 0 : p.xmnga || 0), scrap: t?.bad ?? (found ? p.xmnga || 0 : 0) }; }, end = yieldOf(ops.length - 1), lost = sum(ops.map((_, i) => yieldOf(i).scrap)), { gjahr, monat } = ctx.fiscal('1000', budat), lines = [], made = []; if (!ops.length) ctx.error('RU', '283', `Operation ${p.vornr} in order ${p.aufnr} does not exist`);
  for (const [i, o] of ops.entries()) {
    const { good, scrap } = yieldOf(i), t = p.times?.[i] || p.times?.[0] || {}, d0 = t.from || budat, d1 = t.to || budat, key = { AUFPL: o.AUFPL, APLZL: o.APLZL }, v = db.select('AFVV', key, { fields: ['VGW01', 'VGW02', 'VGW03', 'LMNGA', 'XMNGA', 'RMNGA', 'ISM01', 'ISM02', 'ISM03', 'MGVRG', 'ISDD'] })[0], n = Number(o.RMZHL) + 1, first = n === 1, k = kostl(db, o.ARBID), all3 = good + scrap + again;
    const mins = p.mins || [first ? v.VGW01 : 0, v.VGW02 * all3, v.VGW03 * all3].map(m => Math.round(m * (p.share || 1) * 10) / 10), auto = ops.length > 1 && o !== ops.at(-1);
    db.insert('AFRU', { RUECK: o.RUECK, RMZHL: n, ERSDA: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, BUDAT: budat, ARBID: o.ARBID, WERKS: a.WERKS, LTXA1: p.text, ILE01: 'MIN', ISM01: mins[0], ILE02: 'MIN', ISM02: mins[1], ILE03: 'MIN', ISM03: mins[2], GMNGA: good, LMNGA: good, XMNGA: scrap, RMNGA: again, GMEIN: 'EA', MEINH: 'EA', GRUND: scrap || again ? p.grund || '0010' : '', PERNR: t.pernr || p.pernr || 0, ANZMA: t.crew || 0, ISDD: d0, ISDZ: t.at, ISBD: d0, ISBZ: t.at, IEDD: d1, IEDZ: t.until, AUERU: p.final ? 'X' : '', AUSOR: p.final ? 'X' : '', LEK01: p.final ? 'X' : '', LEK02: p.final ? 'X' : '', LEK03: p.final ? 'X' : '', AUFPL: o.AUFPL, APLZL: o.APLZL, AUFNR: p.aufnr, VORNR: o.VORNR, SATZA: p.final ? 'L40' : 'L20', ORIND: '2', MANUR: auto ? '2' : '1', STNDR: p.mins ? '' : 'X', SMENG: v.MGVRG, SKOKRS: KOKRS, SKOSTL: k, OBMAT: '', KAPTPROG: '' });
    db.update('AFVV', key, { LMNGA: r3(v.LMNGA + good), GMNGA: r3(v.LMNGA + good), XMNGA: r3(v.XMNGA + scrap), RMNGA: r3(v.RMNGA + again), ISM01: r3(v.ISM01 + mins[0]), ISM02: r3(v.ISM02 + mins[1]), ISM03: r3(v.ISM03 + mins[2]), ...(first && { ISDD: d0, ISDZ: t.at }), IEDD: d1, IEDZ: t.until }); if (p.final) release(db, o.AUFPL, o.APLZL); else if (kept(db)) { const open = Math.max(0, v.MGVRG - v.LMNGA - v.XMNGA - good - scrap); db.update('KBED', key, { KRUEREST: 0, KBEAREST: Math.round(Math.max(v.VGW02, v.VGW03) * open / 6) / 10, ISTAD: d0, ISTAU: t.at }); } db.update('AFVC', key, { RMZHL: n });
    status(ctx, o.OBJNR, p.final ? [S.CNF] : [S.PCNF], p.final ? [S.PCNF] : []); ACTIVITIES.forEach((l, i) => { const q = r3(mins[i] / 60); if (q) lines.push({ from: activityObject(k, l), to: a.OBJNR, kstar: KSTAR[l], value: q * activityPrice(db, k, l, gjahr, monat), qty: q, unit: 'STD' }); }); made.push({ rueck: o.RUECK, rmzhl: pad(n, 8), vornr: o.VORNR });
  }
  if (lines.length) { const f = made.at(-1), c = coPost(ctx, { bukrs: '1000', budat, vrgng: 'RKL', text: 'Confirmation ' + p.aufnr, awtyp: 'AFRU', awkey: f.rueck + f.rmzhl, lines: merge(lines) }); for (const m of made) db.update('AFRU', { RUECK: m.rueck, RMZHL: m.rmzhl }, { BELNR_IST: c.belnr }); }
  const last = ops.at(-1) === all.at(-1), started = !h.GSTRI || h.GSTRI === '00000000'; if (last || started || lost) db.update('AFKO', { AUFNR: p.aufnr }, { ...(started && { GSTRI: p.times?.[0]?.from || budat, GSUZI: p.times?.[0]?.at }), ...(lost && { IASMG: r3(h.IASMG + lost) }), ...(last && { IGMNG: r3(h.IGMNG + end.good), RMNGA: r3(h.RMNGA + again), ...(p.final && { GLTRI: p.times?.at(-1)?.to || budat, GEUZI: p.times?.at(-1)?.until }) }) });
  if (last) { status(ctx, a.OBJNR, p.final ? [S.CNF] : [S.PCNF], p.final ? [S.PCNF] : []); db.update('AFPO', { AUFNR: p.aufnr, POSNR: 1 }, { IAMNG: p.final ? r3(h.IGMNG + end.good - h.GAMNG) : 0 }); } else if (!is(S.CNF)) status(ctx, a.OBJNR, [S.PCNF]);
  let taken = null; if (ops[0] === all[0] && !p.noIssue && db.count('RESB', { RSNUM: h.RSNUM, KZEAR: '', XLOEK: '', SCHGT: '', RGEKZ: 'X' })) { taken = withdraw(ctx, { aufnr: p.aufnr, budat, backflush: true, share: p.final ? 1 : Math.min(1, (yieldOf(0).good + yieldOf(0).scrap + again) / h.GAMNG), force: true }); if (taken.mblnr) db.update('AFRU', { RUECK: made[0].rueck, RMZHL: made[0].rmzhl }, { WABLNR: taken.mblnr, MYEAR: taken.mjahr }); if (taken.short.length) failed(ctx, { a, h, budat, at: made[0], short: taken.short }); }
  return { made, taken };
}
// A component that should go with the confirmation and is not there: the movement waits in AFFW with its message until someone posts or deletes it (COGI). The confirmation names it in WEBLNR.
function failed(ctx, { a, h, budat, at, short }) {
  const { db } = ctx, memo = ctx.sys.failedMoves ??= { n: Number(db.query('SELECT MAX("WEBLNR") n FROM "AFRU"')[0].n || 0) }, WEBLNR = pad(++memo.n, 10), k = db.select('AFKO', { AUFNR: a.AUFNR }, { fields: ['DISPO', 'FEVOR'] })[0];
  short.forEach((s, i) => { const b = db.select('RESB', { RSNUM: h.RSNUM, RSPOS: s.rspos }, { fields: ['MATNR', 'WERKS', 'LGORT', 'MEINS', 'SOBKZ', 'KDAUF', 'KDPOS', 'AUFPL', 'APLZL'] })[0]; db.insert('AFFW', { WEBLNR, WEBLPOS: pad(i + 1, 4), ERSDA: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, MATNR: b.MATNR, WERKS: b.WERKS, LGORT: b.LGORT, BWART: '261', SHKZG: 'H', KZVBR: 'V', WAERS: 'INR', SOBKZ: b.SOBKZ, KDAUF: b.KDAUF, KDPOS: b.KDPOS, ERFMG: s.open, ERFME: b.MEINS, AUFNR: a.AUFNR, AUTYP: a.AUTYP, RSNUM: h.RSNUM, RSPOS: s.rspos, RUECK: at.rueck, RMZHL: at.rmzhl, AUFPL: b.AUFPL, APLZL: b.APLZL, AUFPS: 1, FEVOR: k.FEVOR, DISPO: k.DISPO, FWDAT: ctx.date, FWZET: ctx.time, BUDAT: budat, BLDAT: budat, MSGID: 'M7', MSGNO: '021', MSGTY: 'E', MSGV1: 'SL Unrestricted-use', MSGV2: `${s.open} ${b.MEINS}`, MSGV3: b.MATNR.replace(/^0+/, ''), MSGV4: b.WERKS + ' ' + b.LGORT }); });
  db.update('AFRU', { RUECK: at.rueck, RMZHL: at.rmzhl }, { WEBLNR });
}
// Same work centre and activity in one line, so that a confirmation of all operations stays short.
function merge(lines) { const m = new Map(); for (const l of lines) { const x = m.get(l.from); if (x) { x.value += l.value; x.qty = r3(x.qty + l.qty); } else m.set(l.from, { ...l }); } return [...m.values()]; }
const CO11N = (ctx, p) => { if (!p.vornr) ctx.error('QE', '086', 'Enter an operation'); return confirm(ctx, p); };
const CO15 = (ctx, p) => confirm(ctx, { ...p, vornr: undefined });
// Cancels one confirmation. SAP writes a second record with the same figures and turns the activities back. Backflushed material goes back by 262.
function CO13(ctx, { rueck, rmzhl, budat = ctx.date }) {
  const { db } = ctx, key = { RUECK: rueck, RMZHL: rmzhl }, r = db.one('AFRU', key); if (!r) ctx.error('RU', '511', `Confirmation ${rueck} with counter ${rmzhl} does not exist`); if (r.STOKZ || +r.STZHL) ctx.error('RU', '062', `Confirmation ${rueck} counter ${rmzhl} is already cancelled`);
  const a = order(ctx, r.AUFNR), k = { AUFPL: r.AUFPL, APLZL: r.APLZL }, o = db.one('AFVC', k), v = db.one('AFVV', k), h = db.one('AFKO', { AUFNR: r.AUFNR }), n = Number(o.RMZHL) + 1; if (isStatus(db, a.OBJNR, S.TECO) || isStatus(db, a.OBJNR, S.CLSD)) ctx.error('KO', '464', 'The order has been technically completed');
  db.update('AFRU', key, { STOKZ: 'X' }); db.insert('AFRU', { ...r, RMZHL: n, ERSDA: ctx.date, ERNAM: ctx.user, ERZET: ctx.time, BUDAT: budat, STOKZ: 'X', STZHL: r.RMZHL, BELNR_IST: '', WABLNR: '', MYEAR: 0, WEBLNR: '' });
  db.update('AFVC', k, { RMZHL: n }); const lmnga = r3(v.LMNGA - r.LMNGA); db.update('AFVV', k, { LMNGA: lmnga, GMNGA: lmnga, XMNGA: r3(v.XMNGA - r.XMNGA), RMNGA: r3(v.RMNGA - r.RMNGA), ISM01: r3(v.ISM01 - r.ISM01), ISM02: r3(v.ISM02 - r.ISM02), ISM03: r3(v.ISM03 - r.ISM03) });
  const old = ctx.fiscal('1000', r.BUDAT), kst = kostl(db, r.ARBID), lines = ACTIVITIES.map((l, i) => { const q = r3(r['ISM0' + (i + 1)] / 60); return { from: a.OBJNR, to: activityObject(kst, l), kstar: KSTAR[l], value: q * activityPrice(db, kst, l, old.gjahr, old.monat), qty: q, unit: 'STD' }; }).filter(l => l.qty); if (lines.length) { const c = coPost(ctx, { bukrs: '1000', budat, vrgng: 'RKL', text: 'Cancellation ' + r.AUFNR, awtyp: 'AFRU', awkey: rueck + pad(n, 8), lines }); db.update('AFRU', { RUECK: rueck, RMZHL: n }, { BELNR_IST: c.belnr }); }
  const left = db.select('AFRU', { RUECK: rueck, STOKZ: '' }, { fields: ['AUERU'] }), full = left.some(x => x.AUERU === 'X'); status(ctx, o.OBJNR, full ? [S.CNF] : left.length ? [S.PCNF] : [], full ? [] : left.length ? [S.CNF] : [S.CNF, S.PCNF]);
  if (r.XMNGA) db.update('AFKO', { AUFNR: r.AUFNR }, { IASMG: r3(h.IASMG - r.XMNGA) }); const all = operations(ctx, r.AUFPL); if (all.at(-1).APLZL === r.APLZL) { db.update('AFKO', { AUFNR: r.AUFNR }, { IGMNG: r3(h.IGMNG - r.LMNGA), RMNGA: r3(h.RMNGA - r.RMNGA) }); if (!full) status(ctx, a.OBJNR, [S.PCNF], [S.CNF]); }
  if (+r.WEBLNR) db.delete('AFFW', { WEBLNR: r.WEBLNR }); // what never went out needs no way back
  if (+r.WABLNR) { const parts = db.select('MSEG', { MBLNR: r.WABLNR, MJAHR: r.MYEAR, BWART: '261' }, { fields: ['MATNR', 'WERKS', 'LGORT', 'MENGE', 'RSPOS', 'ZEILE'] }); putBack(ctx, { aufnr: r.AUFNR, budat, items: parts.map(s => ({ matnr: s.MATNR, werks: s.WERKS, lgort: s.LGORT, menge: s.MENGE, rspos: s.RSPOS, smbln: r.WABLNR, sjahr: r.MYEAR, smblp: s.ZEILE })) }); }
  return { rueck, rmzhl: pad(n, 8) };
}
export default { CO01, CO40, CO41, CO02: changeOrder, CO05N, COHV, MB26, MIGO_GO, CO11N, CO15, CO13 };
