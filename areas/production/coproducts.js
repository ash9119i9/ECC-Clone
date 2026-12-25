/* Co-products: two parts that come out of one order, here a ring and the disc cut out of its middle. The order has an item for each of them (AFPO).
   Costs gather on the order itself. At month end they are shared out over the items by the equivalence numbers of the order (COBRB-AQZIF, CO8B), under the cost elements they came with.
   Work in process, variances and settlement are then worked out for each item (closing.js). The numbers come from the apportionment structure of the leading product (MAKV, MAKG, MAKZ). */
import { Ctx } from '../../core/system.js';
import { addDays, daysBetween, fiscal, pad, r2, r3, sum } from '../../core/util.js';
import { creator } from '../sales/late.js';
import { coPost, isStatus, balance } from '../co.js';
import { openingStock } from '../edges/trade.js';
import { buying, material, offer, vendor } from '../edges/supply.js';
import { estimate, saveEstimate, setPrice } from './costing.js';
import { numbered } from './master.js';
import { missing } from './orders.js';
import { KOKRS, PLANT } from './settings.js';
import { crewOf } from './shop.js';
import { forget, need } from './structure.js';

export const TYPE = 'ZCO1', KINDS = ['COPRODUCT_SPLIT_WRONG', 'COPRODUCT_NOT_RECEIVED'].flatMap(k => [k, k + '_DECOY']);
const SHOP = '0000101100', OPEN = 99999999, STRUCTURE = '0001', NEVER = '99991231', NONE = '00000000';
export const itemObject = (aufnr, posnr) => 'OP' + pad(aufnr, 12) + pad(posnr, 4);
/* ring, disc, discs from one ring, net weight of each, kilos of plate for one ring, lot, equivalence numbers of ring and disc, new numbers later on?, operations: [work centre, text, set-up, machine, labour minutes for one ring] */
const PAIRS = [
  ['Adapter ring 320/180 for test bench', 'Cover disc 170 for test bench', 1, 6.7, 2.8, 12.9, 24, [7, 3], null, [['LASER-01', 'Cut ring and disc from plate', 15, 4, 2], ['LATHE-01', 'Turn ring to size', 30, 9, 5], ['GRIND-01', 'Deburr and mark both', 5, 1, 4]]],
  ['Clamping ring 260/140 for fixtures', 'Locating disc 130 for fixtures', 1, 4.7, 1.6, 8.6, 30, [3, 1], [2, 1], [['LASER-01', 'Cut ring and disc from plate', 15, 3, 2], ['MILL-01', 'Mill slots into ring', 35, 7, 6], ['GRIND-01', 'Deburr and mark both', 5, 1, 3]]],
  ['Guard ring 420/300 for coupling', 'Base disc 140 for stand', 2, 5.4, 1.8, 13.8, 20, [3, 2], null, [['LASER-01', 'Cut ring and two discs from plate', 15, 5, 3], ['DRILL-01', 'Drill ring', 20, 5, 5], ['GRIND-01', 'Deburr and mark all', 5, 1, 5]]],
];
const most = (db, sql) => +(db.query(sql)[0].n || 0);

export function settings(sys) {
  const { db } = sys, E = { SPRAS: 'E' }, copy = (t, w, more) => { const x = db.one(t, w); if (x && !db.count(t, { ...w, ...more })) { const { MANDT, ...row } = x; db.insert(t, { ...row, ...more }); } };
  copy('T003O', { AUART: 'PP01' }, { AUART: TYPE }); if (!db.count('T003P', { ...E, AUART: TYPE })) db.insert('T003P', { ...E, AUART: TYPE, TXT: 'Order with co-products' }); copy('T399X', { WERKS: PLANT, AUART: 'PP01' }, { AUART: TYPE }); copy('TCO41', { WERKS: PLANT, AUART: 'PP01' }, { AUART: TYPE });
  for (const DFREG of ['PP1', 'PP2']) if (!db.count('TKB2A', { DFREG })) db.insert('TKB2A', { DFREG }); // PP1: to the material, PP2: from the order to its items
}
export function allowed(sys) { sys.db.update('TKB1A', { APROF: 'FERT' }, { ABAUP: '1', AQZIF: 'X' }); } // the profile lets costs go to order items (1: allowed, not required) by equivalence numbers

// ---------- What the other parts of production ask for
// The numbers of the structure on a day, one row for each product. A row holds until its date
export function numbers(db, matnr, werks, date) { const by = new Map(); for (const x of db.select('MAKZ', { MATNR: matnr, WERKS: werks, CSPLIT: STRUCTURE }, { order: 'KUPPL, DATUB' })) if (x.DATUB >= date && !by.has(x.KUPPL)) by.set(x.KUPPL, x.ZIFFR); return by; }
// The part of an estimate that belongs to one product. e: what the whole lot costs, both: the co-products of the BOM, as: the product asked for
export function shareOut(db, e, both, date, as = e.matnr) {
  const n = numbers(db, e.matnr, e.werks, date), all = sum([...n.values()]), f = n.get(as) / all, own = as === e.matnr, x = both.find(b => b.matnr === as), lot = own ? e.lot : -need(x, e.lot), off = r2(e.total * (1 - f)), cut = l => l.map(v => v * f);
  return { ...e, matnr: as, lot, total: r2(e.total - off), split: cut(e.split), lower: cut(e.lower), verid: own ? e.verid : '', items: [...e.items, { typps: 'A', wert: -off, matnr: own ? both[0].matnr : e.matnr, unit: 'EA', menge: own ? need(both[0], e.lot) : -e.lot, preis: 0, kstar: '' }] };
}
// The product whose order brings this one along
export const leader = (db, matnr) => { const p = db.select('STPO', { IDNRK: matnr, KZKUP: 'X' }, { limit: 1 })[0]; return p ? db.select('MAST', { STLNR: p.STLNR }, { limit: 1 })[0]?.MATNR : undefined; };
// The other products of a new order: an item each, their line among the components, and the two settlement rules
export function joint(ctx, { aufnr, objnr, rsnum, matnr, werks, menge, date }, parts, first) {
  const { db } = ctx, n = numbers(db, matnr, werks, date), head = db.one('AFPO', { AUFNR: aufnr, POSNR: 1 }), list = [{ matnr, q: menge }, ...parts.map(p => ({ matnr: p.matnr, q: -need(p, menge), p }))], rule = db.one('COBRB', { OBJNR: objnr });
  db.delete('COBRB', { OBJNR: objnr }); list.forEach(({ matnr: m, q, p }, i) => {
    const POSNR = i + 1, OBJNP = itemObject(aufnr, POSNR); if (!i) db.update('AFPO', { AUFNR: aufnr, POSNR }, { OBJNP }); else {
      const c = db.one('MARC', { MATNR: m, WERKS: werks }); db.insert('AFPO', { ...head, POSNR, OBJNP, MATNR: m, PSMNG: q, VERID: '', UEBTO: 10, INSMK: c.INSMK, LGORT: c.LGPRO || '0001', PLNUM: '' });
      db.insert('RESB', { RSNUM: rsnum, RSPOS: first + i, BDART: 'AR', MATNR: m, WERKS: werks, LGORT: '0001', BDTER: date, BDMNG: q, MEINS: p.unit, SHKZG: 'S', KZKUP: 'X', KZEAR: 'X', WAERS: 'INR', ERFMG: q, ERFME: p.unit, NOMNG: q, AUFNR: aufnr, AFPOS: 1, BAUGR: matnr, POSTP: 'L', POSNR: p.posnr, STLTY: 'M', STLNR: p.stlnr, STLKN: p.node, STPOZ: p.item, STLAL: '01', OBJNR: 'OK' + pad(rsnum, 10) + pad(first + i, 4), PEINH: 1 });
    }
    db.insert('COBRB', { OBJNR: objnr, BUREG: 0, LFDNR: POSNR, PERBZ: 'GES', AQZIF: n.get(m), DFREG: 'PP2', AVORG: 'KOAO', KONTY: 'OP', KOKRS, BUKRS: '1000', AUFNR: aufnr, POSNR, REC_OBJNR1: OBJNP });
    db.insert('COBRA', { OBJNR: OBJNP, ERNAM: ctx.user, ERDAT: ctx.date, URSCH: 'A1', APROF: 'FERT' }); const { MANDT, ...r } = rule; db.insert('COBRB', { ...r, OBJNR: OBJNP, MATNR: m, POSNR, DFREG: 'PP1' });
  });
}
// CO02, settlement rule of the order: other equivalence numbers, one for each item
export function resplit(ctx, aufnr, objnr, split) { const { db } = ctx; split.forEach((v, i) => db.update('COBRB', { OBJNR: objnr, LFDNR: i + 1, KONTY: 'OP' }, { AQZIF: v })); db.update('AUFK', { AUFNR: aufnr }, { AENAM: ctx.user, AEDAT: ctx.date }); }

/* CO8A { aufnr, budat } for one order, CO8B { budat } for all: what lies on the order goes to its items by the equivalence numbers. It runs after the overheads and before work in process. */
export function CO8B(ctx, { budat, aufnr }) {
  const { db } = ctx, done = [], { gjahr, monat } = ctx.fiscal('1000', budat), p = pad(monat, 3);
  for (const o of db.query(`SELECT "AUFNR" a,"OBJNR" o FROM "AUFK" WHERE "MANDT"='800' AND "AUTYP"='10' AND "IDAT3"='00000000' AND "AUART"=? AND "IDAT1"<>'00000000'${aufnr ? ' AND "AUFNR"=?' : ''} ORDER BY 1`, TYPE, ...(aufnr ? [aufnr] : []))) {
    const costs = db.query(`SELECT "KSTAR" k,SUM("WKGBTR") v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"='04' GROUP BY 1 HAVING ABS(SUM("WKGBTR"))>0.005 ORDER BY 1`, o.o); if (!costs.length) continue;
    const rules = db.select('COBRB', { OBJNR: o.o, KONTY: 'OP' }, { order: 'LFDNR' }), all = sum(rules, x => x.AQZIF), nr = ctx.number('CO_BELNR', '01'), lines = [];
    for (const c of costs) { let rest = r2(c.v); rules.forEach((x, i) => { const v = i === rules.length - 1 ? rest : r2(c.v * x.AQZIF / all); rest = r2(rest - v); if (v) lines.push({ from: o.o, to: x.REC_OBJNR1, kstar: c.k, value: v }); }); }
    db.insert('AUAK', { BELNR: nr, KOKRS, BUDAT: budat, BZDAT: budat, BLDAT: budat, CPUDT: ctx.date, WSDAT: budat, KURST: 'M', GJAHR: gjahr, PERIO: p, PERBZ: 'GES', OBJNR: o.o, BUPERIO: p, BUGJAHR: gjahr, VERSN: '000', WRTTP: '04', PERIO_T: p });
    coPost(ctx, { bukrs: '1000', budat, vrgng: 'KOAO', text: 'Shared out ' + o.a, awtyp: 'AUAK', awkey: nr, lines }); const used = { LETJA: gjahr, LETPE: p }; db.update('COBRB', { OBJNR: o.o }, { ...used, ...(+rules[0].ERSJA ? {} : { ERSJA: gjahr, ERSPE: p }) }); done.push(o.a);
  }
  return { orders: done };
}
const CO8A = (ctx, p) => CO8B(ctx, { ...p, aufnr: p.aufnr || ctx.error('00', '055', 'Fill in all required entry fields') });
export const handlers = { CO8A, CO8B };

// ---------- Master data
export function master(sys, c) {
  const { db } = sys, P = sys.master.production, r = sys.rng.fork('production/coproducts'), had = sys.edges; sys.edges = { lastSupplier: addDays(c.start, -58) };
  const mill = vendor(sys, c, r, { trade: '', name: 'Kalptaru Sheet & Plate' }), near = v => r2(v * r.int(95, 107) / 100), plate = [['Steel plate 12 mm S355 for rings', 74], ['Steel plate 16 mm S355 for rings', 77]].map(([txt, price]) => { const m = material(sys, c, r, { txt, matkl: '01001', meins: 'KG', hsn: '7208', price: near(price) }); offer(sys, c, r, mill, m, m.price); m.free = 0; m.v = mill; return m; }); if (had) sys.edges = had; else delete sys.edges;
  const like = db.one('MARC', { MATNR: P.semi.find(s => s.level === 2).x.matnr, WERKS: PLANT }), semi = db.one('MBEW', { MATNR: like.MATNR, BWKEY: PLANT, BWTAR: '' }), centre = Object.fromEntries(P.centres.map(x => [x.arbpl, x])), ctx = new Ctx(sys, 'CK24', creator(c, r, '20240328', 'master'), '20240328', '183000'), clean = (row, more) => { const { MANDT, ...x } = row; return { ...x, ...more }; };
  let stlnr = most(db, `SELECT MAX(CAST("STLNR" AS INTEGER)) n FROM "STZU" WHERE "STLTY"='M'`), plnnr = most(db, `SELECT MAX(CAST("PLNNR" AS INTEGER)) n FROM "PLKO" WHERE "PLNTY"='N'`), kalnr = most(db, `SELECT MAX(CAST("KALN1" AS INTEGER)) n FROM "MBEW"`);
  const part = (txt, kg, lot, on) => {
    const { matnr, erdat } = numbered(db, 70001000, '04', on), by = creator(c, r, erdat, 'master'), gross = r3(kg * 1.04), now = { LFGJA: semi.LFGJA, LFMON: semi.LFMON }, id = pad(++kalnr, 12);
    db.insert('MARA', { MATNR: matnr, ERSDA: erdat, ERNAM: by, VPSTA: 'KEDLB', PSTAT: 'KEDLB', MTART: 'HALB', MBRSH: 'M', MATKL: '07002', MEINS: 'EA', BRGEW: gross, NTGEW: kg, GEWEI: 'KG', DISST: '002', KZKUP: 'X' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'EA', UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: 'KG' });
    db.insert('MARC', clean(like, { MATNR: matnr, DISMM: 'ND', DISLS: '', LOSGR: lot, MAABC: 'C', MMSTA: '', MMSTD: '', NCOST: '', RGEKZ: '', RWPRO: '', EISBE: 0, INSMK: '', LVORM: '', LGPRO: '0001', KZKUP: 'X', ...now })); db.insert('MARD', { MATNR: matnr, WERKS: PLANT, LGORT: '0001', PSTAT: 'L', ERSDA: erdat, ...now, LGPBE: `R-${pad(r.int(1, 12), 2)}-${r.int(1, 6)}` });
    db.insert('MBEW', { MATNR: matnr, BWKEY: PLANT, BWTAR: '', VPRSV: 'S', PEINH: 1, BKLAS: '7900', ...now, PSTAT: 'B', LAEPR: '20240401', EKALR: 'X', HKMAT: 'X', KALN1: id, KALNR: id }); return { matnr, erdat, txt, werks: PLANT, lgort: '0001', meins: 'EA' };
  };
  P.pairs = PAIRS.map(([ring, disc, per, kg, small, cut, lot, first, next, ops], n) => {
    const wish = addDays('20190114', r.int(0, 1400)), a = part(ring, kg, lot, wish), b = part(disc, small, lot * per, a.erdat), on = addDays(a.erdat, r.int(1, 9)), who = { DATUV: on, ANDAT: on, ANNAM: creator(c, r, on, 'planner') }, sheet = plate[n % 2], x = { a, b, per, cut, lot, sheet, ops: ops.length };
    // Parts list: plate, and the disc as a co-product with a negative quantity
    const B = pad(++stlnr, 8); db.insert('STZU', { STLTY: 'M', STLNR: B, STLAN: '1', WRKAN: PLANT, STLDT: on, ZTEXT: ring }); db.insert('MAST', { MATNR: a.matnr, WERKS: PLANT, STLAN: '1', STLNR: B, STLAL: '01', ANDAT: on, ANNAM: who.ANNAM }); db.insert('STKO', { STLTY: 'M', STLNR: B, STLAL: '01', STKOZ: 1, ...who, BMEIN: 'EA', BMENG: 1, STKTX: ring, STLST: '01', WRKAN: PLANT });
    [[sheet.matnr, 'KG', cut, '0010'], [b.matnr, 'EA', -per, '0020', { KZKUP: 'X', POTX1: 'Co-product' }]].forEach(([IDNRK, MEINS, MENGE, POSNR, more], i) => { db.insert('STPO', { STLTY: 'M', STLNR: B, STLKN: i + 1, STPOZ: i + 1, ...who, IDNRK, POSTP: 'L', POSNR, MEINS, MENGE, SANFE: 'X', SANKA: 'X', ...more }); db.insert('STAS', { STLTY: 'M', STLNR: B, STLAL: '01', STLKN: i + 1, STASZ: i + 1, ...who }); });
    // Routing, production version with the structure that shares the costs out
    const N = String(++plnnr), T = { PLNTY: 'N', PLNNR: N }; db.insert('PLKO', { ...T, PLNAL: '01', ZAEHL: 1, ...who, VERWE: '1', WERKS: PLANT, STATU: '4', PLNME: 'EA', LOSVN: 0, LOSBS: OPEN, VAGRP: '002', KTEXT: ring }); db.insert('MAPL', { MATNR: a.matnr, WERKS: PLANT, ...T, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, ...who });
    ops.forEach(([w, t, setup, mach, lab], i) => { db.insert('PLAS', { ...T, PLNAL: '01', PLNFL: '000000', PLNKN: i + 1, ZAEHL: i + 1, ...who }); db.insert('PLPO', { ...T, PLNKN: i + 1, ZAEHL: i + 1, ...who, VORNR: pad((i + 1) * 10, 4), STEUS: 'PP01', ARBID: centre[w].id, OBJTY: 'A', WERKS: PLANT, LTXA1: t, MEINH: 'EA', UMREN: 1, UMREZ: 1, BMSCH: 1, LAR01: 'SETUP', VGE01: 'MIN', VGW01: setup, LAR02: 'MACH', VGE02: 'MIN', VGW02: mach, LAR03: 'LABOUR', VGE03: 'MIN', VGW03: lab, LOANZ: 1, ANZZL: 1, CKSELKZ: 'X' }); });
    db.insert('MKAL', { MATNR: a.matnr, WERKS: PLANT, VERID: '0001', BDATU: NEVER, ADATU: on, STLAL: '01', STLAN: '1', PLNTY: 'N', PLNNR: N, ALNAL: '01', BESKZ: 'E', BSTMI: 0, BSTMA: OPEN, TEXT1: 'Ring with disc', PRFG_F: '1', PRFG_R: '1', PRFG_S: '1', PRDAT: '20240401', ALORT: '0001', CSPLT: STRUCTURE });
    const M = { MATNR: a.matnr, WERKS: PLANT, CSPLIT: STRUCTURE }, until = next && addDays(c.start, r.int(230, 330)); db.insert('MAKV', { ...M, KTEXT: 'By plate and work' }); db.insert('MAKG', { ...M });
    for (const [z, DATUB] of next ? [[first, until], [next, NEVER]] : [[first, NEVER]]) [a, b].forEach((m, i) => db.insert('MAKZ', { ...M, KUPPL: m.matnr, DATUB, ZIFFR: z[i] }));
    forget(db); for (const m of [a, b]) { const e = estimate(ctx, { matnr: a.matnr, werks: PLANT, date: '20240401', as: m.matnr }); saveEstimate(ctx, e, { date: '20240401', status: 'FR' }); setPrice(db, m.matnr, PLANT, m.price = r2(e.total / e.lot), '20240401'); } return x;
  }); forget(db);
}
export function opening(sys, c) {
  const l = sys.master.production.pairs; for (const x of l) x.sheet.free += x.lot * x.cut * 2.2; const sheets = [...new Set(l.map(x => x.sheet))];
  openingStock(sys, c, [...l.flatMap(x => [{ matnr: x.a.matnr, menge: Math.ceil(x.lot * .7) }, { matnr: x.b.matnr, menge: Math.ceil(x.lot * x.per * .7) }]), ...sheets.map(m => ({ matnr: m.matnr, menge: m.free = Math.ceil(m.free) }))].map(i => ({ ...i, lgort: '0001' })), 'Stock rings and discs');
}

// ---------- Two years of rings and discs, a lot every three weeks or so
export function history(h) {
  const { sys, c, U, last } = h, { db } = sys, r = h.rng.fork('production/coproducts'), pairs = sys.master.production.pairs, B = buying(h, r), { at, ok, store } = B, by = U.by, span = daysBetween(c.start, last), crewAt = crewOf(sys), person = (kostl, d) => { const l = crewAt(kostl, d, d, d); return l.length ? r.pick(l) : 0; }, hm = m => pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + '00';
  const lots = pairs.flatMap((x, i) => { const out = []; for (let d = 9 + i * 7; d < span - 4; d += r.int(18, 25)) out.push({ x, i, on: d }); return out; }), mark = (way, n) => { for (const l of r.shuffle(lots.filter(l => !l.way && l.on > 25 && l.on < span - 60)).slice(0, Math.max(1, Math.round(n * Math.min(1, span / 730))))) l.way = way; };
  mark('split', r.int(7, 10)); mark('same', r.int(3, 4)); mark('never', r.int(7, 10)); mark('late', r.int(4, 6));
  for (const l of lots) {
    const { x, i } = l, start = addDays(c.start, l.on), kg = r3(x.lot * x.cut), planner = U.planners[i % U.planners.length];
    at(addDays(start, -17), e => { const m = x.sheet; if (m.free < kg) { const menge = Math.ceil(kg * 2.3 - m.free); m.free += menge; B.whole(e, m.v, [{ m, menge }], r.int(6, 10)); } m.free = r3(m.free - kg); });
    at(addDays(start, -3), e => {
      const o = ok(e, 'CO01', planner, { matnr: x.a.matnr, menge: x.lot, auart: TYPE, gstrp: start, gltrp: addDays(start, 9) }); if (!o) return;
      if (l.way === 'split' || l.way === 'same') at(addDays(e.date, r.int(0, 1)), f => { const [p, q] = db.select('COBRB', { OBJNR: 'OR' + o.aufnr, KONTY: 'OP' }, { order: 'LFDNR' }).map(z => z.AQZIF); ok(f, 'CO02', planner, { aufnr: o.aufnr, split: l.way === 'same' ? r.pick([[p * 10, q * 10], [p * 2, q * 2]]) : r.pick([[q, p], [1, 1], [p, q * 10], [p + 6, q]]) }); }, 12, 16);
      at(start > addDays(e.date, 1) ? start : addDays(e.date, 2), f => begin(f, o, l, 25), 7, 8);
    });
    for (const w of [16, 23, 30]) at(addDays(start, w), e => { for (const m of [x.a, x.b]) { const have = B.stock(m), lot = m === x.a ? x.lot : x.lot * x.per; if (have >= 1) B.use(e, m, Math.min(have, Math.max(1, lot / 3 * r.int(85, 115) / 100)), SHOP); } }, 8, 16);
  }
  function begin(e, o, l, tries) {
    const who = r.pick(by.scheduler); if (missing({ db }, o.rsnum).length) { if (tries) at(addDays(e.date, 1), f => begin(f, o, l, tries - 1), 7, 8); return; }
    if (ok(e, 'CO02', who, { aufnr: o.aufnr, release: true, print: true })) at(e.date, f => ok(f, 'MB26', store(PLANT), { aufnr: o.aufnr, budat: f.date }) && at(addDays(f.date, 1), g => work(g, o, l, 0, l.x.lot), 14, 20), 10, 13);
  }
  function work(e, o, l, i, n) {
    const op = o.route[i], end = i === o.ops - 1, bad = r.chance(.2) ? r.int(1, Math.max(1, Math.round(n * .05))) : 0, share = r.int(91, 111) / 100, until = Math.max(375, +e.time.slice(0, 2) * 60 + +e.time.slice(2, 4) - r.int(2, 9)), good = n - bad;
    if (!ok(e, 'CO11N', r.pick(by.operator), { aufnr: o.aufnr, vornr: op.VORNR, lmnga: good, xmnga: bad, final: true, budat: e.date, share, ...(bad && { grund: r.pick(['0010', '0020', '0030']) }), times: [{ from: e.date, at: hm(Math.max(360, until - Math.max(5, Math.ceil(n * op.VGW03 * share)))), to: e.date, until: hm(until), pernr: person(op.centre.kostl, e.date), crew: 1, good, bad }] })) return;
    if (!end) return at(addDays(e.date, r.int(1, 2)), f => work(f, o, l, i + 1, good), 14, 20); done(e, o, l, good);
  }
  // Rings and discs go to the store, mostly together. Sometimes the discs come weeks later, or nobody ever books them
  function done(e, o, l, n) {
    const teco = d => at(d, f => { ok(f, 'COHV', U.planners[l.i % U.planners.length], { orders: [o.aufnr], action: 'teco' }); at(addDays(f.date, 48), g => shut(g, o, 4)); }, 9, 16), discs = f => ok(f, 'MIGO_GO', store(PLANT), { aufnr: o.aufnr, posnr: 2, menge: n * l.x.per - (r.chance(.15) ? 1 : 0), budat: f.date, final: true });
    at(addDays(e.date, 1), f => {
      ok(f, 'MIGO_GO', store(PLANT), { aufnr: o.aufnr, menge: n, budat: f.date, final: true }); if (l.way === 'never') return teco(addDays(f.date, r.int(5, 24)));
      if (l.way === 'late') return at(addDays(f.date, r.int(12, 30)), g => { discs(g); teco(addDays(g.date, r.int(1, 5))); }, 10, 15); at(f.date, g => discs(g), 14, 16); teco(addDays(f.date, r.int(3, 7)));
    }, 10, 13);
  }
  const shut = (e, o, tries) => { if (![0, 1, 2].some(i => balance(db, i ? itemObject(o.aufnr, i) : 'OR' + o.aufnr))) return ok(e, 'COHV', by.costing[0], { orders: [o.aufnr], action: 'close' }); if (tries) at(addDays(e.date, 31), f => shut(f, o, tries - 1)); };
}

// ---------- The answer key, by the definitions in KINDS.md
export function derive(sys, c) {
  const { db } = sys, end = sys.now || c.end, q = (s, ...a) => db.query(s, ...a), r = sys.rng.fork('production/coproducts key'), few = (l, n) => r.shuffle(l).slice(0, n), add = (kind, key, objects, fact, expected, note) => sys.truth.push({ kind, sub: 'transactions', key, objects, fact, expected, note }), near = [];
  const list = q(`SELECT u."AUFNR" a,u."OBJNR" o,u."IDAT2" d,k."GSTRP" s,p."MATNR" m,p."PWERK" w,p."WEMNG" got,p."PSMNG" n,p."XLOEK" x,p."POSNR" i,f."MATNR" lead,f."WEMNG" first,f."LTRMI" l1,p."LTRMI" l2 FROM "AFPO" p JOIN "AFPO" f ON f."MANDT"=p."MANDT" AND f."AUFNR"=p."AUFNR" AND f."POSNR"='0001' JOIN "AUFK" u ON u."MANDT"=p."MANDT" AND u."AUFNR"=p."AUFNR" JOIN "AFKO" k ON k."MANDT"=p."MANDT" AND k."AUFNR"=p."AUFNR" WHERE p."MANDT"='800' AND p."POSNR">'0001' AND p."OBJNP"<>'' ORDER BY 1`);
  for (const x of list) { // COPRODUCT_SPLIT_WRONG: the numbers in the order share out differently from the structure that was valid at its start
    const rule = db.select('COBRB', { OBJNR: x.o, KONTY: 'OP' }, { order: 'LFDNR' }), all = sum(rule, y => y.AQZIF), was = rule.map(y => y.AQZIF), n = numbers(db, x.lead, x.w, x.s), now = numbers(db, x.lead, x.w, NEVER), items = db.select('AFPO', { AUFNR: x.a }, { order: 'POSNR', fields: ['MATNR'] }).map(y => y.MATNR), should = items.map(m => n.get(m)), part = l => l[0] / sum(l), text = l => l.join(':');
    if (Math.abs(was[0] / all - part(should)) > 0.001) { const v = r2(-sum(q(`SELECT "WKGBTR" v FROM "COEP" WHERE "OBJNR"=? AND "WRTTP"='04' AND "VRGNG"='KOAO'`, x.o), y => y.v)); add('COPRODUCT_SPLIT_WRONG', x.a, [x.a, ...items], `The order shares its costs out ${text(was)}, the structure of ${x.lead} says ${text(should)}${v ? `. ${v} INR went to the items` : ''}`, { numbers: should, moved: r2(v * (was[0] / all - part(should))) }, 'COBRB-AQZIF, MAKZ-ZIFFR'); }
    else if (was.join() !== should.join()) near.push([x, items, `Other numbers (${text(was)}), but the same shares as ${text(should)}`]); else { const later = items.map(m => now.get(m)); if (Math.abs(part(later) - part(was)) > 0.001) near.push([x, items, `The structure has other numbers today (${text(later)}). ${text(was)} was valid when the order started`]); }
  }
  for (const g of [near.filter(x => x[2].startsWith('Other')), few(near.filter(x => x[2].startsWith('The')), 4)]) for (const [x, items, t] of g) add('COPRODUCT_SPLIT_WRONG_DECOY', x.a, [x.a, ...items], t, 'nothing', 'COBRB-AQZIF, MAKZ-DATUB');
  // COPRODUCT_NOT_RECEIVED: completed, the leading product was received, the other one never
  const price = m => { const b = db.one('MBEW', { MATNR: m, BWKEY: PLANT, BWTAR: '' }); return b.STPRS / (b.PEINH || 1); }; for (const x of list) if (x.d !== NONE && x.first > 0 && !x.got && !x.x) { const [k] = q(`SELECT p."PSMNG" a FROM "AFPO" p WHERE p."MANDT"='800' AND p."AUFNR"=? AND p."POSNR"='0001'`, x.a), n = Math.round(x.first * x.n / k.a); add('COPRODUCT_NOT_RECEIVED', x.a, [x.a, x.m], `${x.first} pieces of ${x.lead} were received, none of ${x.m}, and the order was completed on ${x.d}`, { pieces: n, value: r2(n * price(x.m)), do: 'find the pieces and receive them' }, 'AFPO-WEMNG of the second item'); }
  for (const x of few(list.filter(x => x.got && x.l2 !== NONE && daysBetween(x.l1, x.l2) >= 7), 5)) add('COPRODUCT_NOT_RECEIVED_DECOY', x.a, [x.a, x.m], `Received on ${x.l2}, ${daysBetween(x.l1, x.l2)} days after the leading product`, 'nothing', 'AFPO-LTRMI'); for (const x of few(list.filter(x => !x.got && x.d === NONE && x.s < end), 3)) add('COPRODUCT_NOT_RECEIVED_DECOY', x.a, [x.a, x.m], 'The order is still running', 'nothing', 'AUFK-IDAT2');
}
