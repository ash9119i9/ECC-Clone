// Reads what a product is made of and how it is made: valid BOM items, routing operations, production versions. Read once, then kept in memory until a change (CS02, CA02).
import { r3 } from '../../core/util.js';
import { chosen, forgetModel, model } from './configure.js';

const memory = new WeakMap(), of = db => { let m = memory.get(db); if (!m) memory.set(db, m = { bom: new Map(), day: '', list: new Map(), route: new Map(), version: new Map(), kind: new Map(), centre: new Map() }); return m; };
export const forget = db => { memory.delete(db); forgetModel(db); };
const once = (map, k, f) => { let v = map.get(k); if (v === undefined) map.set(k, v = f()); return v; };

// Material type, unit and how it is procured. These fields don't change in this plant.
export const kind = (db, matnr, werks) => once(of(db).kind, matnr + werks, () => { const a = db.select('MARA', { MATNR: matnr }, { fields: ['MTART', 'MEINS'] })[0], c = db.select('MARC', { MATNR: matnr, WERKS: werks }, { fields: ['SOBSL', 'BESKZ', 'DISPO', 'FEVOR', 'LGPRO', 'RGEKZ', 'DZEIT', 'NCOST', 'BSTRF', 'BSTMI', 'DISLS', 'SBDKZ'] })[0], v = db.select('MBEW', { MATNR: matnr, BWKEY: werks, BWTAR: '' }, { fields: ['BKLAS'] })[0]; return { ...a, ...c, ...v, phantom: c?.SOBSL === '50', text: db.one('MAKT', { MATNR: matnr, SPRAS: 'E' })?.MAKTX || '' }; });

// owner: { vbeln, posnr } looks for a BOM of this sales order item first (KDST)
function rows(db, matnr, werks, stlal, owner) {
  const own = owner && db.select('KDST', { VBELN: owner.vbeln, VBPOS: owner.posnr, MATNR: matnr, WERKS: werks }, { limit: 1 })[0]; if (own) stlal = own.STLAL;
  return once(of(db).bom, own ? 'K' + own.STLNR + own.STLAL : `${matnr}|${werks}|${stlal}`, () => {
    const m = own || db.one('MAST', { MATNR: matnr, WERKS: werks, STLAN: '1', STLAL: stlal }), k = m && { STLTY: own ? 'K' : 'M', STLNR: m.STLNR }, head = m && db.one('STKO', { ...k, STLAL: stlal }); if (!head || head.STLST !== '01' || head.LOEKZ || head.LKENZ) return null; // only an active BOM counts
    const items = new Map(db.select('STPO', k).map(p => [p.STLKN, p])), picks = new Map(); for (const s of db.select('STAS', { ...k, STLAL: stlal }, { order: 'STLKN, DATUV, STASZ' })) { if (!picks.has(s.STLKN)) picks.set(s.STLKN, []); picks.get(s.STLKN).push(s); }
    return { stlty: k.STLTY, stlnr: m.STLNR, stlal, from: head.DATUV, base: head.BMENG || 1, list: [...picks].map(([n, s]) => ({ item: items.get(n), s })).filter(x => x.item) };
  });
}
/* The components of one piece on a date. Phantoms are replaced by their own components.
   { matnr, menge with scrap, net, ausch, bulk, node, item, posnr, stlnr, unit, below: the phantom it came from, own: bought or made for one order only }
   config: the characteristic values of a configured product; only items that belong to the variant are taken. */
export function explode(db, { matnr, werks, date, stlal = '01', config, owner }) {
  const m = of(db); if (m.day !== date) { m.day = date; m.list.clear(); }
  const know = config && model(db, matnr), work = () => {
    const b = rows(db, matnr, werks, stlal, owner); if (!b || b.from > date) return null; const parts = [];
    for (const { item, s } of b.list) {
      const now = s.filter(x => x.DATUV <= date).at(-1); if (!now || now.LKENZ) continue; const pick = know && +item.KNOBJ ? chosen(know, item.KNOBJ, config) : {}; if (!pick) continue; const k = kind(db, item.IDNRK, werks), net = r3(pick.qty ?? item.MENGE) / b.base, menge = net * (1 + item.AUSCH / 100);
      if (k.phantom) { for (const p of explode(db, { matnr: item.IDNRK, werks, date })?.parts || []) parts.push({ ...p, net: p.net * net, menge: p.menge * menge, below: item.IDNRK }); continue; }
      parts.push({ matnr: item.IDNRK, menge, net, ausch: item.AUSCH, bulk: !!item.SCHGT, node: item.STLKN, item: item.STPOZ, posnr: item.POSNR, stlnr: b.stlnr, stlty: b.stlty, unit: item.MEINS, type: k.MTART, ...(k.SBDKZ === '1' && { own: true }), ...(item.KZKUP && { co: true }) });
    }
    return { stlnr: b.stlnr, stlty: b.stlty, stlal: b.stlal, parts };
  };
  return config || owner ? work() : once(m.list, `${matnr}|${werks}|${stlal}`, work);
}
// Quantity of a component for a lot, in whole pieces where the unit is a piece. A by-product has a negative quantity: it comes out of the work.
export const need = (p, lot) => p.menge < 0 ? -need({ ...p, menge: -p.menge }, lot) : ['EA', 'ST'].includes(p.unit) ? Math.ceil(p.menge * lot - 1e-6) : r3(Math.ceil(p.menge * lot * 100 - 1e-6) / 100);

export function versions(db, matnr, werks) { return once(of(db).version, matnr + werks, () => db.select('MKAL', { MATNR: matnr, WERKS: werks }, { order: 'VERID' }).filter(v => !v.MKSP)); }
export const versionFor = (db, matnr, werks, lot, date) => versions(db, matnr, werks).find(v => lot >= v.BSTMI && lot <= v.BSTMA && v.ADATU <= date && v.BDATU >= date);

// Operations of a routing with their work centre. Times are minutes. variant: { matnr, config } leaves out the operations of other variants.
export function routing(db, plnnr, plnal = '01', variant) {
  if (variant) { const all = routing(db, plnnr, plnal), m = model(db, variant.matnr); return { ...all, ops: all.ops.filter(o => !+o.KNOBJ || chosen(m, o.KNOBJ, variant.config)) }; }
  return plnnr ? once(of(db).route, plnnr + plnal, () => {
    const k = { PLNTY: 'N', PLNNR: plnnr }, chosen = db.select('PLAS', { ...k, PLNAL: plnal, LOEKZ: '' }), all = new Map(db.select('PLPO', k).map(o => [o.PLNKN, o]));
    const parts = new Map(db.select('PLMZ', { ...k, PLNAL: plnal }).map(z => [z.STLKN, z.PLNKN]));
    return { parts, ops: chosen.map(s => all.get(s.PLNKN)).toSorted((a, b) => a.VORNR < b.VORNR ? -1 : 1).map(o => ({ ...o, centre: centre(db, o.ARBID) })) };
  }) : { parts: new Map(), ops: [] };
}
export const centre = (db, id) => once(of(db).centre, id, () => { const h = db.one('CRHD', { OBJTY: 'A', OBJID: id }); return { arbpl: h.ARBPL, kapid: h.KAPID, kostl: db.one('CRCO', { OBJTY: 'A', OBJID: id }).KOSTL, count: db.one('KAKO', { KAPID: h.KAPID })?.AZNOR || 1 }; });
export const centreByName = (db, arbpl, werks) => once(of(db).centre, arbpl + werks, () => { const id = db.one('CRHD', { ARBPL: arbpl, WERKS: werks }).OBJID; return { id, ...centre(db, id) }; });

// Price of an activity in a fiscal year and period, from KP26 (table COST).
export function activityPrice(db, kostl, lstar, year, period) { return once(of(db).kind, `price|${kostl}|${lstar}|${year}`, () => db.one('COST', { LEDNR: '00', OBJNR: `KL1000${kostl}${lstar}`, GJAHR: year, WRTTP: '01', VERSN: '000' }) || {})['TKG' + String(period).padStart(3, '0')] ?? 0; }
