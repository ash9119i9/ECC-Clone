// Product costing: cost estimate by BOM and routing (CK11N, CK40N), marking and releasing the standard price with revaluation of the stock (CK24).
import { r2, r3, pad, sum, addDays } from '../../core/util.js';
import { post } from '../../modules/fi-post.js';
import { valuate, account, line, checkPeriod, ownPrices } from '../../modules/mm-inventory.js';
import { estimators } from '../sales/orders.js';
import { KSTAR, KOKRS, COSTED, OVERHEAD, ACTIVITIES, overheadsOf } from './settings.js';
import { explode, routing, need, kind, activityPrice, versionFor, versions } from './structure.js';
import { leader, shareOut } from './coproducts.js';

// Columns of the cost component split (KEPH)
const PART = { ROH: 1, VERP: 2, SETUP: 3, MACH: 4, LABOUR: 5, materialOverhead: 6, productionOverhead: 7 }, COLUMNS = 7;
const empty = () => Array(COLUMNS + 1).fill(0), col = i => 'KST' + pad(i, 3);
// The split of one piece as estimated last. Without an estimate everything counts as material.
function splitOf(ctx, matnr, werks, price, run) {
  const now = run?.get(matnr); if (now) return now; const { db } = ctx, m = db.select('MBEW', { MATNR: matnr, BWKEY: werks, BWTAR: '' }, { fields: ['KALN1'] })[0], s = empty();
  const k = +m.KALN1 && db.select('KEPH', { BZOBJ: '0', KALNR: m.KALN1, KALKA: COSTED.kalka, KKZST: '' }, { order: 'KADKY DESC', limit: 1 })[0], h = k && db.one('KEKO', { BZOBJ: '0', KALNR: m.KALN1, KALKA: COSTED.kalka, KADKY: k.KADKY });
  if (!k) { s[1] = price; return s; } for (let i = 1; i <= COLUMNS; i++) s[i] = k[col(i)] / (h.LOSGR || 1); return s;
}
/* Costs one lot. Bought parts at moving average price, own parts at the price in run (the same costing run) or at standard price.
   config and owner: the variant of a sales order item, with its own BOM if there is one.
   as: the co-product of this order that is asked for, without it the product itself. A co-product alone is estimated by the order of its leading product.
   Returns { matnr, lot, total, items, split, lower, ... } or null when there is no valid BOM. */
export function estimate(ctx, { matnr, werks, date, lot, run, config, owner, as }) {
  const { db } = ctx, { gjahr, monat } = ctx.fiscal('1000', date), size = lot || db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['LOSGR'] })[0]?.LOSGR || 10, v = versionFor(db, matnr, werks, size, date) || versions(db, matnr, werks)[0], b = explode(db, { matnr, werks, date, stlal: v?.STLAL || '01', config, owner }), both = b?.parts.filter(p => p.co) || []; if (!b) { const lead = !config && leader(db, matnr); return lead ? estimate(ctx, { matnr: lead, werks, date, run, as: matnr }) : null; }
  const items = [], split = empty(), lower = empty(), put = (typps, part, wert, x) => { wert = r2(wert); items.push({ typps, wert, ...x }); if (part) split[PART[part]] += wert; return wert; }; let base = 0, activity = 0;
  for (const p of b.parts) {
    if (p.bulk || p.co) continue; const m = db.select('MBEW', { MATNR: p.matnr, BWKEY: werks, BWTAR: '' }, { fields: ['VPRSV', 'STPRS', 'VERPR', 'PEINH'] })[0], own = p.type === 'HALB' || p.type === 'FERT', q = need(p, size), made = run?.get(p.matnr), price = own ? made ? r2(sum(made)) : m.STPRS : m.VERPR / (m.PEINH || 1), x = { matnr: p.matnr, menge: q, unit: p.unit, preis: r2(price), kstar: own ? KSTAR.semiUse : p.type === 'VERP' ? KSTAR.packUse : KSTAR.rawUse, ausch: p.ausch };
    if (q < 0) { put('M', p.type === 'VERP' ? 'VERP' : 'ROH', q * price, { ...x, kstar: KSTAR.output }); continue; } // a by-product takes its value off, without overhead
    if (own) { const w = put('M', null, q * price, x), s = splitOf(ctx, p.matnr, werks, price, run), all = sum(s) || 1; for (let i = 1; i <= COLUMNS; i++) { const y = w * s[i] / all; split[i] += y; lower[i] += y; } } else base += put('M', p.type === 'VERP' ? 'VERP' : 'ROH', q * price, x);
  }
  const route = routing(db, v?.PLNNR, v?.ALNAL, config && { matnr, config }); for (const o of route.ops) ACTIVITIES.forEach((l, i) => { const min = o['VGW0' + (i + 1)] * (i ? size : 1), h = r3(min / 60), price = activityPrice(db, o.centre.kostl, l, gjahr, monat); if (h) activity += put('E', l, h * price, { lstar: l, kostl: o.centre.kostl, arbid: o.ARBID, vornr: o.VORNR, steus: o.STEUS, menge: h, unit: 'STD', preis: price, kstar: KSTAR[l] }); });
  if (base) put('G', 'materialOverhead', base * OVERHEAD.material / 100, { kstar: KSTAR.materialOverhead, kostl: overheadsOf(db, werks).material }); if (activity) put('G', 'productionOverhead', activity * OVERHEAD.production / 100, { kstar: KSTAR.productionOverhead, kostl: overheadsOf(db, werks).support[0][0] });
  const e = { matnr, werks, lot: size, total: r2(sum(items, i => i.wert)), items, split, lower, stlnr: b.stlnr, stlal: b.stlal, plnnr: v?.PLNNR, plnal: v?.ALNAL, verid: v?.VERID, noTime: route.ops.length > 0 && !activity }; return both.length ? shareOut(db, e, both, date, as) : e;
}
// Writes the estimate: header, split (this level and below) and the items. item: the sales order item that it belongs to, { kalnr, vbeln, posnr, cuobj }, costed with the variant for sales orders.
export function saveEstimate(ctx, e, { date, status = 'KA', item }) {
  const { db } = ctx, how = item ? { ...COSTED, ...SOLD } : COSTED, kalnr = item?.kalnr || db.one('MBEW', { MATNR: e.matnr, BWKEY: e.werks, BWTAR: '' }).KALN1, key = { BZOBJ: '0', KALNR: kalnr, KALKA: how.kalka, KADKY: date, TVERS: COSTED.tvers, BWVAR: how.bwvar, KKZMA: '' }, { gjahr, monat } = ctx.fiscal('1000', date), bad = e.noTime ? 1 : 0;
  if (db.count('KEKO', key)) for (const t of ['KEKO', 'KEPH']) db.delete(t, key); db.delete('CKIS', { LEDNR: '00', ...key });
  db.insert('KEKO', { ...key, MATNR: e.matnr, WERKS: e.werks, BWKEY: e.werks, KOKRS, KADAT: date, BIDAT: addDays(`${+gjahr + 1}0401`, -1), BWDAT: date, ALDAT: date, VERID: e.verid, STNUM: e.stlnr, STLAN: '1', STALT: e.stlal, PLNNR: e.plnnr, PLNTY: e.plnnr ? 'N' : '', PLNAL: e.plnal, LOSGR: e.lot, MEINS: 'EA', ERFNM: ctx.user, CPUDT: ctx.date, CPUTIME: ctx.time, FEH_ANZ: bad, FEH_STA: bad && status === 'KA' ? 'KF' : status, MAXMSG: bad ? 'W' : '', FREIG: status === 'FR' ? 'X' : '', KALSM: COSTED.kalsm, KLVAR: how.klvar, ...(item && { VBELN: item.vbeln, POSNR: item.posnr, CUOBJ: item.cuobj }), POPER: monat, BDATJ: gjahr, BESKZ: e.from ? 'F' : 'E', ...(e.from && { SOBSL: e.sobsl, SOBES: '7', SOWRK: e.from }), ELEHK: '01', HWAER: 'INR', ...(status === 'FR' && { FREIDAT: ctx.date, FREIUSR: ctx.user, VORMDAT: ctx.date, VORMUSR: ctx.user }) });
  for (const [k, s] of [['', e.split], ['X', e.lower]]) if (!k || sum(s)) db.insert('KEPH', { ...key, KEART: 'H', KKZST: k, ...Object.fromEntries(s.map((v, i) => [col(i), r2(v)]).slice(1)) });
  e.items.forEach((i, n) => db.insert('CKIS', { LEDNR: '00', ...key, POSNR: n + 1, STATP: 'Y', TYPPS: i.typps, KSTAR: i.kstar, BUKRS: '1000', WERKS: i.from || e.werks, MATNR: i.matnr, GPREIS: i.preis || 0, PEINH: i.preis ? 1 : 0, PMEHT: i.unit, WERTN: i.wert, WRTFW_POS: i.wert, FWAER: 'INR', MENGE: i.menge || 0, MEEHT: i.unit, LSTAR: i.lstar, KOSTL: i.kostl, ARBID: i.arbid || 0, VORNR: i.vornr, STEUS: i.steus, AUSPROZ: i.ausch || 0 }));
  return { kalnr, price: r2(e.total / e.lot) };
}
// Costing of a sales order item (T459K-KALKU: when the order is saved). A quotation only needs the figure. Its price values the stock that is kept for the item.
const SOLD = { klvar: 'PPC4', kalka: '20', bwvar: '009' };
estimators.push((ctx, { row, config, save }) => {
  const e = estimate(ctx, { matnr: row.MATNR, werks: row.WERKS, date: ctx.date, lot: Math.max(1, row.KWMENG), config }); if (!e) return null; if (!save) return { cost: r2(e.total / e.lot) };
  const kalnr = ctx.number('KALKNR', '02', { len: 12 }), { price } = saveEstimate(ctx, e, { date: ctx.date, item: { kalnr, vbeln: row.VBELN, posnr: row.POSNR, cuobj: row.CUOBJ } }); return { cost: price, set: { KALNR: kalnr, KALVAR: SOLD.klvar, KALSM_K: COSTED.kalsm, KLVAR: SOLD.klvar } };
});
ownPrices.push((ctx, owner, matnr, bwkey) => {
  if (owner.sobkz !== 'E') return; const p = ctx.db.select('VBAP', { VBELN: owner.vbeln, POSNR: owner.posnr, MATNR: matnr }, { fields: ['KALNR'] })[0]; if (!+p?.KALNR) return;
  const k = ctx.db.select('KEKO', { KALNR: p.KALNR, KALKA: SOLD.kalka }, { limit: 1 })[0], s = k && ctx.db.select('KEPH', { BZOBJ: '0', KALNR: k.KALNR, KALKA: k.KALKA, KADKY: k.KADKY, KKZST: '' }, { limit: 1 })[0]; void bwkey;
  return s && { VPRSV: 'S', PEINH: 1, KALN1: k.KALNR, ...Object.fromEntries(['STPRS', 'VERPR'].map(f => [f, r2(sum(Array.from({ length: COLUMNS }, (_, i) => s[col(i + 1)])) / k.LOSGR)])) };
});
// Products at standard price that a plant gets from another one, and the plants that have them.
export const transferred = (db, werks) => db.query(`SELECT m."MATNR" n FROM "MARC" m JOIN "MBEW" b ON b."MANDT"=m."MANDT" AND b."MATNR"=m."MATNR" AND b."BWKEY"=m."WERKS" AND b."BWTAR"='' JOIN "MARA" a ON a."MANDT"=m."MANDT" AND a."MATNR"=m."MATNR" WHERE m."MANDT"='800' AND m."WERKS"=? AND m."SOBSL"='40' AND m."LVORM"='' AND a."MTART"='FERT' AND b."VPRSV"='S' ORDER BY 1`, werks).map(x => x.n);
export const receivers = db => db.query(`SELECT DISTINCT "WERKS" w FROM "MARC" WHERE "MANDT"='800' AND "SOBSL"='40' ORDER BY 1`).map(x => x.w).filter(w => transferred(db, w).length);
export const setPrice = (db, matnr, werks, price, date) => db.update('MBEW', { MATNR: matnr, BWKEY: werks, BWTAR: '' }, { STPRS: price, VERPR: price, LAEPR: date });

function CK11N(ctx, p) { const e = estimate(ctx, { werks: '1010', date: ctx.date, ...p }); if (!e) ctx.error('CK', '344', `Material ${p.matnr} plant ${p.werks || '1010'}: BOM not found`); return { ...saveEstimate(ctx, e, { date: p.date || ctx.date }), total: e.total, lot: e.lot }; }
/* A plant that gets a product from another plant of the company (special procurement 40, table T460A) takes over what it costs there: one item, the same split, everything from the level below. */
export function takeOver(ctx, { matnr, werks, date }) {
  const { db } = ctx, sobsl = db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['SOBSL'] })[0]?.SOBSL, from = sobsl && db.one('T460A', { WERKS: werks, SOBSL: sobsl })?.WRK02, k = from && db.select('KEKO', { MATNR: matnr, WERKS: from, KADKY: date }, { limit: 1 })[0]; if (!k) return null;
  const p = db.select('KEPH', { BZOBJ: '0', KALNR: k.KALNR, KALKA: k.KALKA, KADKY: date, KKZST: '' }, { limit: 1 })[0], split = [0, ...Array.from({ length: COLUMNS }, (_, i) => p[col(i + 1)])], total = r2(sum(split));
  return { matnr, werks, lot: k.LOSGR, total, items: [{ typps: 'M', wert: total, matnr, menge: k.LOSGR, unit: k.MEINS, preis: r2(total / k.LOSGR), kstar: KSTAR.semiUse, from }], split, lower: split, sobsl, from, noTime: k.FEH_STA === 'KF' };
}
// Costing run: all own parts, lowest level first, each with the new prices of the level below. MARC-NCOST: not costed. Then the products that come from another plant.
function CK40N(ctx, { werks = '1010', date }) {
  const { db } = ctx, run = new Map(), done = new Map(); let ok = 0; const errors = [];
  const cost = matnr => { if (done.has(matnr)) return; done.set(matnr, 1); const v = versions(db, matnr, werks)[0], b = explode(db, { matnr, werks, date, stlal: v?.STLAL || '01' }); if (!b && !leader(db, matnr)) { errors.push(matnr); return; } if (kind(db, matnr, werks).NCOST) return; for (const p of b?.parts || []) if (p.type === 'HALB') cost(p.matnr); const e = estimate(ctx, { matnr, werks, date, run }); saveEstimate(ctx, e, { date }); run.set(matnr, e.split.map(v => v / e.lot)); ok++; };
  for (const m of db.query(`SELECT m."MATNR" n FROM "MARC" m JOIN "MARA" a ON a."MANDT"=m."MANDT" AND a."MATNR"=m."MATNR" WHERE m."WERKS"=? AND a."MTART" IN ('FERT','HALB') AND m."LVORM"='' AND m."SOBSL"='' ORDER BY 1`, werks)) cost(m.n);
  for (const m of transferred(db, werks)) { const e = takeOver(ctx, { matnr: m, werks, date }); if (e) { saveEstimate(ctx, e, { date }); ok++; } }
  return { costed: ok, errors };
}
/* action mark: the estimate becomes the future standard price. action release: it becomes the current one from the first day of the period, and stock on hand is revalued:
   document type PR, stock account against revaluation (UMB). Only once in a period, and only in the current one. */
function CK24(ctx, { werks = '1010', date, action }) {
  const { db } = ctx, { gjahr, monat } = ctx.fiscal('1000', date), from = action === 'mark' ? 'KA' : 'VO', set = db.select('KEKO', { WERKS: werks, KALKA: COSTED.kalka, KADKY: date, FEH_STA: action === 'mark' ? ['KA', 'KF'] : 'VO' }, { order: 'MATNR' }); if (!set.length) ctx.error('CK', '845', 'Cost estimate does not exist');
  const lines = []; let changed = 0; if (action === 'release') checkPeriod(ctx, '1000', date);
  for (const k of set) {
    const w = { MATNR: k.MATNR, BWKEY: werks, BWTAR: '' }, key = { BZOBJ: '0', KALNR: k.KALNR, KALKA: k.KALKA, KADKY: date, TVERS: k.TVERS, BWVAR: k.BWVAR, KKZMA: '' }, p = db.one('KEPH', { ...key, KKZST: '' }), price = r2(sum(Array.from({ length: COLUMNS }, (_, i) => p[col(i + 1)])) / k.LOSGR);
    if (action === 'mark') { if (k.FEH_STA === 'KF') continue; db.update('KEKO', key, { FEH_STA: 'VO', VORMDAT: ctx.date, VORMUSR: ctx.user }); db.update('MBEW', w, { ZPLPR: price, PDATZ: gjahr, PPRDZ: pad(monat, 3), BWVA1: k.BWVAR, VERS1: k.TVERS, KALKZ: 'X' }); changed++; continue; }
    const { m, prctr } = valuate(ctx, { matnr: k.MATNR, bwkey: werks, dq: 0, dv: 0, period: { gjahr, monat } }), nv = r2(m.LBKUM * price), diff = r2(nv - m.SALK3);
    db.update('KEKO', key, { FEH_STA: 'FR', FREIG: 'X', FREIDAT: ctx.date, FREIUSR: ctx.user });
    db.update('MBEW', w, { STPRV: m.STPRS, STPRS: price, LAEPR: ctx.date, SALK3: nv, VPLPR: m.LPLPR, LPLPR: price, ZPLPR: 0, PDATV: m.PDATL, PPRDV: m.PPRDL, PDATL: gjahr, PPRDL: pad(monat, 3), PDATZ: 0, PPRDZ: 0, KALKZ: '', KALKL: 'X', BWVA2: k.BWVAR, VERS2: k.TVERS }); changed++;
    if (!diff) continue; const x = { matnr: k.MATNR, werks, prctr }, bk = { bwkey: werks, bklas: m.BKLAS };
    lines.push({ ...line('BSX', account(ctx, 'RPCA', 'BSX', bk), diff, diff), ...x, BUSTW: 'PR01', VPRSV: m.VPRSV }, { ...line('AUM', account(ctx, 'RPCA', 'UMB', { ...bk, shkzg: diff > 0 ? 'H' : 'S' }), -diff, -diff), ktosl: 'UMB', ...x });
  }
  const docs = []; for (let i = 0; i < lines.length; i += 900) docs.push(post(ctx, { bukrs: '1000', blart: 'PR', bldat: date, budat: date, bktxt: 'Price change', awtyp: 'PRCHG', awkey: ctx.number('PRCHG', '01') + gjahr, glvor: 'RMPR', lines: lines.slice(i, i + 900) }));
  return { changed, docs };
}
export default { CK11N, CK40N, CK24 };
