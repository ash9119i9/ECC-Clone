// The GST fields that SAP added to accounting documents in 2017 (notes 2410105, 2415115): HSN or SAC code, GST partner and place of supply on every line with a tax code.
// The state where the supply takes place decides the tax: the same state as the supplier's means CGST and SGST, another one IGST.
import { hooks, PARTNER, plantOf } from './fi-post.js';
export const GST_START = '20170701';
// Service codes (SAC) and goods codes (HSN) that a clerk reads off a bill without a material: [from account, to account, code]
export const ON_BILL = [[417000, 417999, '998719'], [451000, 451999, '998717'], [470000, 470999, '997212'], [471000, 471999, '27160000'], [472000, 472999, '27101944'], [473000, 473999, '998413'], [474000, 474099, '996511'], [474100, 474999, '996412'], [475000, 475999, '997137'], [476000, 476999, '48201090'], [477000, 477999, '998361'], [478000, 478199, '998221'], [478200, 478999, '997137'], [479000, 479999, '997113'], [800000, 899999, '998717']];
const onBill = hkont => ON_BILL.find(([a, b]) => +hkont >= a && +hkont <= b)?.[2] || '';
// State of a plant, else of the company's first plant
export const homeState = (db, bukrs, werks) => (werks && db.select('T001W', { WERKS: werks }, { fields: ['REGIO'] })[0] || db.select('T001W', { VKORG: bukrs }, { order: 'WERKS', limit: 1, fields: ['REGIO'] })[0])?.REGIO || '';
const goods = (db, matnr, werks) => matnr && werks ? db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['STEUC'], limit: 1 })[0]?.STEUC || '' : '';
function code(db, l) {
  if (l.ebeln) { const p = db.select('EKPO', { EBELN: l.ebeln, EBELP: l.ebelp || 0 }, { fields: ['J_1BNBM', 'MATNR', 'WERKS'] })[0]; if (p) return p.J_1BNBM || goods(db, p.MATNR, p.WERKS) || (p.MATNR ? '' : onBill(l.hkont) || '998719'); }
  if (l.VBEL2) { const o = db.select('VBAP', { VBELN: l.VBEL2, POSNR: l.POSN2 || 0 }, { limit: 1, fields: ['MATNR', 'WERKS'] })[0]; if (o) return goods(db, o.MATNR, o.WERKS); }
  return l.matnr ? goods(db, l.matnr, l.werks) : l.koart === 'A' ? '84798999' : onBill(l.hkont);
}
const shipTo = (db, doc, lines) => { if (doc.awtyp !== 'VBRK') return ''; const of = v => v && db.select('VBPA', { VBELN: v, PARVW: 'WE' }, { fields: ['KUNNR'], order: 'POSNR', limit: 1 })[0]?.KUNNR; return of(doc.awkey) || of(lines.find(l => l.VBEL2)?.VBEL2); };
hooks.before.push((ctx, { bukrs, kokrs }, lines, doc) => {
  const { db } = ctx; if (doc.budat < GST_START || !lines.some(l => l.mwskz) || db.one('T001', { BUKRS: bukrs }).LAND1 !== 'IN') return;
  const main = lines.find(l => PARTNER[l.koart] && !l.umskz) || lines.find(l => PARTNER[l.koart]); if (!main) return;
  const P = PARTNER[main.koart], nr = main[P.given], was = doc.stblg && db.select('BSEG', { BUKRS: bukrs, BELNR: doc.stblg, GJAHR: doc.stjah, GST_PART: nr }, { fields: ['PLC_SUP'], limit: 1 })[0], other = main.koart === 'D' && db.select('KNA1', { KUNNR: shipTo(db, doc, lines) || nr }, { fields: ['LAND1', 'REGIO'] })[0];
  // What we buy is supplied where our plant is, what we sell where the goods go: to the ship-to party of the billing document. Exports have no state.
  const place = was ? was.PLC_SUP : main.koart === 'K' ? homeState(db, bukrs, plantOf(db, kokrs, lines)) : other?.LAND1 === 'IN' ? other.REGIO : '', codes = new Map();
  for (const l of lines) if (l.mwskz || l === main) {
    l.GST_PART ??= nr; l.PLC_SUP ??= place; if (PARTNER[l.koart] || doc.taxes?.some(t => t.hkont === l.hkont && t.mwskz === l.mwskz)) continue;
    const c = l.HSN_SAC ??= code(db, l), best = codes.get(l.mwskz); if (c && !(best?.v >= l.dmbtr)) codes.set(l.mwskz, { c, v: l.dmbtr });
  }
  for (const l of lines) if (l.mwskz && !PARTNER[l.koart]) l.HSN_SAC ??= codes.get(l.mwskz)?.c || ''; // a tax line has the code of the largest item it belongs to
});
// The tax code of a bill: CGST and SGST when the vendor is in the state of the plant or company, else IGST. bukrs: company code, or a plant.
export const homeTax = (db, lifnr, bukrs) => db.one('LFA1', { LIFNR: lifnr })?.REGIO === (db.one('T001W', { WERKS: bukrs })?.REGIO || homeState(db, bukrs)) ? 'G1' : 'I1';
