// Price of one item: finds the condition records, works out the values step by step as the pricing procedure says, and gives the rows for KONV.
import { r2, r3, pad } from '../../core/util.js';
import { exchangeRate } from '../../modules/fi-post.js';

// Where each condition sits in procedure ZGSTIN: step, counter, account key, category, class, calculation, statistical
const AT = { PR00: [11, 1, 'ERL', '', 'B', 'C'], PN00: [11, 2, 'ERL', '', 'B', 'C'], VA00: [12, 1, 'ERL', '', 'B', 'C'], K004: [101, 1, 'ERS', '', 'A', 'A'], K005: [101, 2, 'ERS', '', 'A', 'A'], K007: [101, 3, 'ERS', '', 'A', 'A'], HI01: [101, 4, 'ERS', '', 'A', 'A'], HI02: [101, 5, 'ERS', '', 'A', 'A'], RB00: [105, 1, 'ERS', '', 'A', 'B'], R100: [110, 1, 'ERS', '', 'A', 'A'], KF00: [815, 1, 'ERF', 'F', 'B', 'B'],
  JOCG: [900, 1, 'JOC', 'D', 'D', 'A'], JOSG: [900, 2, 'JOS', 'D', 'D', 'A'], JOIG: [900, 3, 'JOI', 'D', 'D', 'A'], SKTO: [930, 1, '', 'E', 'A', 'A', 'X'], VPRS: [940, 1, '', 'G', 'B', 'C', 'X'] };
export const isTax = k => k === 'JOCG' || k === 'JOSG' || k === 'JOIG';
export const rate = (ctx, from, to, date) => from === to ? 1 : exchangeRate(ctx, from, to, date);

// The record valid on the day, from one of the condition tables A002 tax, A004 material, A005 and A305 customer and material, A007 customer, A304 price list, A064 and A065 a node of the customer hierarchy, A901 surcharge for an option of a variant.
function record(db, tab, key, date) {
  const valid = { DATBI: { op: '>=', v: date }, DATAB: { op: '<=', v: date } };
  const a = db.select(tab, { KAPPL: 'V', ...key, ...valid }, { fields: ['KNUMH'], limit: 1 })[0]; if (!a) return null;
  const p = db.select('KONP', { KNUMH: a.KNUMH, KOPOS: 1 }, { fields: ['KBETR', 'KONWA', 'KPEIN', 'KMEIN', 'MWSK1', 'LOEVM_KO'] })[0]; return p && !p.LOEVM_KO ? { knumh: a.KNUMH, ...p } : null;
}
export const variantKey = (vkorg, vtweg, matnr, cond) => vkorg + vtweg + matnr.padEnd(18) + cond;
const taxCache = new WeakMap();
function taxRecord(db, kschl, cls, date) { let m = taxCache.get(db); if (!m) taxCache.set(db, m = new Map()); const k = kschl + cls; if (!m.has(k)) m.set(k, record(db, 'A002', { KSCHL: kschl, ALAND: 'IN', TAXK1: '1', TAXM1: cls }, date)); return m.get(k); }

const condition = (d, KSCHL, p, more) => ({ KSCHL, KBETR: p.KBETR, WAERS: p.KONWA === '%' ? '' : p.KONWA || d.waerk, KKURS: 1, KPEIN: p.KPEIN || 0, KMEIN: p.KMEIN || '', KNUMH: p.knumh || '', KHERK: p.knumh ? 'A' : 'C', MWSK1: p.MWSK1 || '', ...more });
// CGST and SGST within a state, IGST between states, a zero rate for exports
export function taxes(ctx, d, taxm1) {
  if (d.abroad) return [condition(d, 'JOIG', { KBETR: 0, KONWA: '%', MWSK1: 'A0' })];
  return (d.sameState ? ['JOCG', 'JOSG'] : ['JOIG']).flatMap(k => { const p = taxRecord(ctx.db, k, taxm1, d.date); return p ? [condition(d, k, p, { KHERK: 'A' })] : []; });
}
// The nodes above a customer, the nearest first (KNVH). Only groups made for this purpose count (account group 0012): a branch below its head office is another matter.
export function nodesAbove(db, kunnr, vkorg, vtweg, date) {
  const out = []; for (let k = kunnr; out.length < 4;) { const h = db.select('KNVH', { HITYP: 'A', KUNNR: k, VKORG: vkorg, VTWEG: vtweg, SPART: '00', DATAB: { op: '<=', v: date }, DATBI: { op: '>=', v: date } }, { fields: ['HKUNNR'], limit: 1 })[0]; if (!h?.HKUNNR || !db.count('KNA1', { KUNNR: h.HKUNNR, KTOKD: '0012' })) break; out.push(k = h.HKUNNR); } return out;
}
const found = (list, f) => { for (const x of list) { const p = f(x); if (p) return p; } return null; };
/* d: { vkorg, ref (channel that keeps the prices), nodes (of the customer hierarchy, the nearest first), kunnr, waerk, date, kurrf (document to local currency), abroad, sameState, skonto }
   x: { matnr, taxm1, meins, netpr (typed in, per base unit), free, gift (free goods: the price is shown and taken off again), freight, rebate, cost (per base unit, local), variant: keys of the surcharges for the options chosen } */
export function conditions(ctx, d, x) {
  const { db } = ctx, out = [], add = (KSCHL, p, more) => out.push(condition(d, KSCHL, p, more)), area = { VKORG: d.vkorg, VTWEG: d.ref };
  if (!x.free) {
    const own = record(db, 'A305', { KSCHL: 'PR00', ...area, KUNNR: d.kunnr, MATNR: x.matnr, KFRST: '' }, d.date), list = own || record(db, 'A304', { KSCHL: 'PR00', ...area, MATNR: x.matnr, KFRST: '' }, d.date);
    if (x.netpr !== undefined) add('PR00', { ...(list || {}), KBETR: x.netpr, KONWA: d.waerk, KPEIN: 1, KMEIN: x.meins }, { KHERK: 'C', KMPRS: 'X' });
    else if (!list) return null; // no price: the document stays incomplete
    else add('PR00', list, { KKURS: list.KONWA === d.waerk ? 1 : Math.round(rate(ctx, list.KONWA, 'INR', d.date) / rate(ctx, d.waerk, 'INR', d.date) * 1e5) / 1e5 });
    if (x.netpr === undefined) for (const v of x.variant || []) { const p = record(db, 'A901', { KSCHL: 'VA00', ...area, MATNR: x.matnr, VARCOND: v }, d.date); if (p) add('VA00', p, { VARCOND: v, KKURS: p.KONWA === d.waerk ? 1 : Math.round(rate(ctx, p.KONWA, 'INR', d.date) / rate(ctx, d.waerk, 'INR', d.date) * 1e5) / 1e5 }); }
    if (x.netpr === undefined && !x.gift) for (const [k, p] of [['K004', record(db, 'A004', { KSCHL: 'K004', ...area, MATNR: x.matnr }, d.date)], ['K005', record(db, 'A005', { KSCHL: 'K005', ...area, KUNNR: d.kunnr, MATNR: x.matnr }, d.date)], ['K007', record(db, 'A007', { KSCHL: 'K007', ...area, SPART: '00', KUNNR: d.kunnr }, d.date)], ['HI01', found(d.nodes || [], n => record(db, 'A064', { KSCHL: 'HI01', ...area, SPART: '00', HIENR: n }, d.date))], ['HI02', found(d.nodes || [], n => record(db, 'A065', { KSCHL: 'HI02', ...area, SPART: '00', HIENR: n, MATNR: x.matnr }, d.date))]]) if (p) add(k, p); if (x.gift) add('R100', { KBETR: -1000, KONWA: '%' }, { KHERK: 'A' });
    if (x.rebate) add('RB00', { KBETR: -x.rebate }); if (x.freight) add('KF00', { KBETR: x.freight });
    out.push(...taxes(ctx, d, x.taxm1));
    if (d.skonto) add('SKTO', { KBETR: -10 * d.skonto, KONWA: '%' }, { KHERK: 'A' });
  }
  if (x.cost !== undefined) add('VPRS', { KBETR: x.cost, KONWA: 'INR', KPEIN: 1, KMEIN: x.meins }, { KHERK: 'A', KKURS: Math.round(1e5 / d.kurrf) / 1e5 });
  return out;
}
/* Works out all values for a quantity in base units. share: part of the original quantity, for amounts that belong to the whole item. cost: the real cost of the delivery, local currency.
   sign -1 is not needed: returns and credit memos keep positive values and are marked with SHKZG. */
export function evaluate(conds, q, { share = 1, cost, kurrf = 1, date } = {}) {
  let gross = 0, off = 0, freight = 0, tax = 0, wavwr = 0, code = '', skf = 0, extra = 0; const rows = [];
  for (const c of conds) {
    const [stunr, zaehk, key, type, koaid, krech, stat] = AT[c.KSCHL]; let base, v;
    if (c.KSCHL === 'VPRS') { base = q; if (cost !== undefined) { wavwr = cost; c.KBETR = q ? r2(cost / q) : 0; } else wavwr = r2(q * c.KBETR); v = r2(wavwr / kurrf); }
    else if (krech === 'C') { base = q; v = r2(q * c.KBETR * c.KKURS / (c.KPEIN || 1)); gross += v; }
    else if (krech === 'B') { v = r2(c.KBETR * share); base = v; if (c.KSCHL === 'KF00') freight = v; else off += v; }
    else if (isTax(c.KSCHL)) { base = r2(gross + off + freight); v = r2(base * c.KBETR / 1000); tax = r2(tax + v); code = c.MWSK1; }
    else if (c.KSCHL === 'SKTO') { base = r2(gross + off + freight + tax); v = r2(base * c.KBETR / 1000); skf = base; }
    else { base = r2(gross); v = r2(gross * c.KBETR / 1000); off += v; }
    rows.push({ STUNR: stunr, ZAEHK: c.KSCHL === 'VA00' ? ++extra : zaehk, KAPPL: 'V', KDATU: date, KRECH: krech, KAWRT: r2(base), KUMZA: krech === 'C' ? 1 : 0, KUMNE: krech === 'C' ? 1 : 0, KNTYP: type, KSTAT: stat || '', KVSL1: key, KOAID: koaid, KOPOS: c.KNUMH ? 1 : 0, KWERT: v, KSTEU: c.KHERK === 'C' ? 'C' : 'A', ...c });
  }
  const netwr = r2(gross + off + freight); return { rows, netwr, brtwr: r2(gross), mwsbp: tax, wavwr, mwskz: code, kzwi1: r2(gross), kzwi2: r2(gross + off), skfbp: skf || r2(netwr + tax) };
}
// Reads the conditions of a stored item back, to use them for another quantity.
export const stored = rows => rows.sort((a, b) => a.STUNR - b.STUNR || a.ZAEHK - b.ZAEHK).map(k => ({ KSCHL: k.KSCHL, KBETR: k.KBETR, WAERS: k.WAERS, KKURS: k.KKURS, KPEIN: k.KPEIN, KMEIN: k.KMEIN, KNUMH: k.KNUMH, KHERK: k.KHERK, MWSK1: k.MWSK1, KMPRS: k.KMPRS, ...(k.VARCOND && { VARCOND: k.VARCOND }) }));
export const itemConditions = (db, knumv, posnr) => stored(db.select('KONV', { KNUMV: knumv, KPOSN: posnr }, { fields: ['STUNR', 'ZAEHK', 'KSCHL', 'KBETR', 'WAERS', 'KKURS', 'KPEIN', 'KMEIN', 'KNUMH', 'KHERK', 'MWSK1', 'KMPRS', 'VARCOND'] }));
export function writeConditions(db, knumv, posnr, rows, more = {}) { for (const k of rows) db.insert('KONV', { KNUMV: knumv, KPOSN: posnr, ...k, ...more }); }
export const perUnit = (v, q) => q ? r2(v / q) : 0;
export { r2, r3, pad };
