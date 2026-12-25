// Helpers for the topics 11 to 15, problems that start in the factory. Not a topic (index.js takes files that begin with two digits).
// Own products with parts list, routing and price, own bought parts, own suppliers and customers, and the way of a production lot, a stock count, a costing.
import { Ctx } from '../../core/system.js';
import { addDays, daysBetween, fiscal, pad, r2, r3 } from '../../core/util.js';
import { balance, isStatus } from '../co.js';
import { put } from '../kit.js';
import { clock, work } from '../edges/own.js';
import { buying, material, offer, vendor } from '../edges/supply.js';
import { customer, openingStock, price, sale } from '../edges/trade.js';
import { CHARACTERISTICS } from '../logistics/customizing.js';
import { IE01, IP41, call } from '../maintenance/plant.js';
import { TYPES } from '../maintenance/settings.js';
import { creator } from '../sales/late.js';
import { estimate, saveEstimate, setPrice } from '../production/costing.js';
import { numbered } from '../production/master.js';
import { missing } from '../production/orders.js';
import { crewOf } from '../production/shop.js';
import { forget } from '../production/structure.js';

export { addDays, clock, daysBetween, fiscal, forget, pad, r2, r3, work };
export const PLANT = '1010', LINE = '0006', DONE = '0002', OPEN = 99999999, NONE = '00000000';
export const SHOP = '0000101100', ASSEMBLY = '0000101200', PAINT = '0000101300', QUALITY = '0000101500';
const VENDORS = 'Kirtimala Rubber Works;Shantivan Forgings;Devgad Bright Bars;Mauli Precision Turning;Trimbak Bearing House;Suyash Seal Works;Ambika Fastener Stores;Pandurang Hose Company;Tembhi Packaging;Nivrutti Coatings;Rukmini Windings;Sonai Die Castings;Girnar Gasket Works;Vetal Spring Works;Panhala Cable House;Koyna Plastics;Jejuri Metal Pressings;Warna Filters'.split(';');
const CUSTOMERS = 'Sindhudurg Pump House;Purandar Agro Stores;Malvan Marine Supplies;Rajgad Water Systems;Khandala Hotel Services;Ajanta Dairy Equipment;Chaphekar Borewells;Tarkarli Boat Yard;Mahabal Fire Services;Satpuda Irrigation;Lonavla Pools;Girna Sugar Machinery;Panchganga Dye House;Vasota Engineering;Harishchandragad Estates;Bhuikot Trading;Dapoli Orchards;Umaji Process Plants;Kalsubai Cold Stores;Tilari Rubber Estates;Nagzira Paper;Yelkot Foundry Supplies'.split(';');
export const bagOf = (sys, nr) => sys.chains['a' + nr] ??= {};
const share = sys => sys.chains.factory ??= { vendors: 0, customers: 0, days: new Set(), missing: [] };
// A storage location of its own next to the assembly line, so the counts and the normal work of the raw material store don't touch these parts
export const line = sys => { if (!sys.db.count('T001L', { WERKS: PLANT, LGORT: LINE })) sys.db.insert('T001L', { WERKS: PLANT, LGORT: LINE, LGOBE: 'Line store' }); };
const top = (db, sql) => +(db.query(sql)[0].n || 0), clean = (row, more) => { const { MANDT, ...x } = row; return { ...x, ...more }; };

// ---------- Master data ----------
export function plantOf(sys, c, r) {
  const { db } = sys, X = share(sys), P = sys.master.production, K = { goods: [], products: [] };
  // Own names, so the lists of the other topics stay as long as they are
  K.vendor = (trade, more = {}) => { const taken = new Set(sys.edges.suppliers), v = vendor(sys, c, r, { trade, name: VENDORS[X.vendors++ % VENDORS.length], ...more }); sys.edges.suppliers = taken; return v; };
  K.customer = (more = {}) => customer(sys, c, r, { name: CUSTOMERS[X.customers++ % CUSTOMERS.length], limit: 4900000, ...more });
  K.buy = (v, x) => { const m = material(sys, c, r, { lgort: LINE, matkl: '01003', hsn: '7318', kg: .1, ...x, price: r2(x.price * r.int(96, 105) / 100) }); if (v) { m.infnr = offer(sys, c, r, v, m, x.per ? r2(m.price * x.per[1]) : m.price, x.per && { meins: x.per[0], umrez: x.per[1] }); m.v = v; } Object.assign(m, { shelf: 0, coming: [], open: x.open || 0 }); K.goods.push(m); return m; };
  K.offer = (v, m, price, unit) => offer(sys, c, r, v, m, price, unit);
  // A bought part that is kept in batches and inspected at every receipt. chars: the characteristics of its inspection plan
  K.inspect = (m, chars) => {
    const nr = pad(top(db, `SELECT MAX(CAST("PLNNR" AS INTEGER)) n FROM "PLKO" WHERE "PLNTY"='Q'`) + 1, 8), key = { PLNTY: 'Q', PLNNR: nr }, d = addDays(m.erdat, r.int(2, 20)), q = creator(c, r, d, 'quality'), made = { DATUV: d, ANDAT: d, ANNAM: q }; m.chars = chars.map((k, j) => { const [, text, unit, lo, hi] = CHARACTERISTICS.find(z => z[0] === k); return { k, nr: (j + 1) * 10, text, unit, lo, hi }; });
    db.update('MARA', { MATNR: m.matnr }, { XCHPF: 'X' }); db.update('MARC', { MATNR: m.matnr, WERKS: PLANT }, { XCHPF: 'X', QMATV: 'X' }); db.insert('QMAT', { ART: '01', MATNR: m.matnr, WERKS: PLANT, PPL: 'X', MER: 'X', INSMK: 'X', APA: 'X', AKTIV: 'X', MPDAU: 1 });
    db.insert('PLKO', { ...key, PLNAL: '01', ZAEHL: 1, ...made, VERWE: '5', WERKS: PLANT, STATU: '4', PLNME: m.meins, LOSBS: OPEN, KTEXT: 'Incoming ' + m.txt.slice(0, 31) }); db.insert('MAPL', { MATNR: m.matnr, WERKS: PLANT, ...key, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, ...made }); db.insert('PLPO', { ...key, PLNKN: 1, ZAEHL: 1, ...made, VORNR: '0010', STEUS: 'QM01', WERKS: PLANT, LTXA1: 'Check on arrival', MEINH: m.meins, UMREN: 1, UMREZ: 1, BMSCH: 1 });
    for (const x of m.chars) db.insert('PLMK', { ...key, PLNKN: 1, KZEINSTELL: '', MERKNR: x.nr, ZAEHL: 1, GUELTIGAB: d, ERSTELLER: q, ERSTELLDAT: d, QPMK_REF: '', QPMK_ZAEHL: PLANT, VERWMERKM: x.k, MKVERSION: '000001', KURZTEXT: x.text, STELLEN: 2, MASSEINHSW: x.unit, TOLERANZOB: x.hi, TOLOBNI: 'X', TOLERANZUN: x.lo, TOLUNNI: 'X' }); return m;
  };
  /* A product that is made here. x: { txt, kg, lot, parts: [[part, quantity in one piece, unit]], ops: [[work centre, text, set-up, machine, labour minutes]], base (quantity of the parts list), gain (list price over cost), type FERT or HALB, flush (parts go with the confirmation), serial } */
  K.product = x => {
    const type = x.type || 'FERT', fert = type === 'FERT', { matnr, erdat: on } = numbered(db, 70001000, '04', x.from || addDays('20190114', r.int(0, 1500))), by = creator(c, r, on, 'master'), gross = r3(x.kg * 1.04), now = { LFGJA: fiscal(addDays(c.start, -1)).gjahr, LFMON: fiscal(addDays(c.start, -1)).monat }, pstat = fert ? 'KVEDLB' : 'KEDLB', base = x.base || 1, p = { werks: PLANT, lgort: DONE, meins: 'EA', matkl: '07001', flush: true, gain: 1.42, ...x, matnr, stock: 0, promised: 0 };
    const like = db.one('MARC', { MATNR: (fert ? P.products.find(y => y.x?.matnr) : P.semi.find(s => s.level === 2)).x.matnr, WERKS: PLANT });
    db.insert('MARA', { MATNR: matnr, ERSDA: on, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: type, MBRSH: 'M', MATKL: fert ? '07001' : '07002', MEINS: 'EA', BRGEW: gross, NTGEW: x.kg, GEWEI: 'KG', ...(fert && { TRAGR: '0001', MTPOS_MARA: 'NORM', PRDHA: '0000100001' }) }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: x.txt, MAKTG: x.txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'EA', UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: 'KG' });
    db.insert('MARC', clean(like, { MATNR: matnr, PSTAT: pstat, DISMM: 'ND', DISLS: '', LOSGR: x.lot, BSTMI: 0, BSTMA: 0, BSTRF: 0, EISBE: 0, MAABC: 'C', MMSTA: '', MMSTD: '', NCOST: '', SBDKZ: '2', SOBSL: '', STRGR: '', RGEKZ: p.flush ? '1' : '', RWPRO: '', INSMK: '', LVORM: '', CUOBJ: '', STDPD: '', XCHPF: '', SERNP: x.serial ? 'RP01' : '', ...(x.both && { BESKZ: 'X' }), LGPRO: DONE, LGFSB: DONE, ...now }));
    db.insert('MARD', { MATNR: matnr, WERKS: PLANT, LGORT: DONE, PSTAT: 'L', ERSDA: on, ...now, LGPBE: `P-${pad(r.int(1, 12), 2)}-${r.int(1, 6)}` }); db.insert('MBEW', { MATNR: matnr, BWKEY: PLANT, BWTAR: '', VPRSV: 'S', PEINH: 1, BKLAS: fert ? '7920' : '7900', ...now, PSTAT: 'B', LAEPR: '20240401', EKALR: 'X', HKMAT: 'X' });
    const B = p.stlnr = pad(top(db, `SELECT MAX(CAST("STLNR" AS INTEGER)) n FROM "STZU" WHERE "STLTY"='M'`) + 1, 8), from = p.from = addDays(on, r.int(1, 9)), who = { DATUV: from, ANDAT: from, ANNAM: creator(c, r, from, 'planner') }; db.insert('STZU', { STLTY: 'M', STLNR: B, STLAN: '1', WRKAN: PLANT, STLDT: from, ZTEXT: x.txt }); db.insert('MAST', { MATNR: matnr, WERKS: PLANT, STLAN: '1', STLNR: B, STLAL: '01', ANDAT: from, ANNAM: who.ANNAM });
    db.insert('STKO', { STLTY: 'M', STLNR: B, STLAL: '01', STKOZ: 1, ...who, BMEIN: 'EA', BMENG: base, STKTX: x.txt, STLST: '01', WRKAN: PLANT });
    p.parts = x.parts.map(([m, n], i) => { const k = { STLTY: 'M', STLNR: B, STLKN: i + 1 }; db.insert('STPO', { ...k, STPOZ: i + 1, ...who, IDNRK: m.matnr, POSTP: 'L', POSNR: pad((i + 1) * 10, 4), MEINS: m.meins, MENGE: r3(n * base), SANFE: 'X', SANKA: 'X' }); db.insert('STAS', { STLTY: 'M', STLNR: B, STLAL: '01', STLKN: i + 1, STASZ: i + 1, ...who }); return { m, n, said: n }; }); // n: what really goes in. said: what the parts list says
    const N = p.plnnr = String(top(db, `SELECT MAX(CAST("PLNNR" AS INTEGER)) n FROM "PLKO" WHERE "PLNTY"='N'`) + 1), T = { PLNTY: 'N', PLNNR: N }; db.insert('PLKO', { ...T, PLNAL: '01', ZAEHL: 1, ...who, VERWE: '1', WERKS: PLANT, STATU: '4', PLNME: 'EA', LOSVN: 0, LOSBS: OPEN, VAGRP: fert ? '001' : '002', KTEXT: x.txt }); db.insert('MAPL', { MATNR: matnr, WERKS: PLANT, ...T, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, ...who });
    x.ops.forEach(([w, t, setup, mach, lab], i) => { const a = db.one('CRHD', { OBJTY: 'A', ARBPL: w, WERKS: PLANT }).OBJID; db.insert('PLAS', { ...T, PLNAL: '01', PLNFL: '000000', PLNKN: i + 1, ZAEHL: i + 1, ...who }); db.insert('PLPO', { ...T, PLNKN: i + 1, ZAEHL: i + 1, ...who, VORNR: pad((i + 1) * 10, 4), STEUS: 'PP01', ARBID: a, OBJTY: 'A', WERKS: PLANT, LTXA1: t, MEINH: 'EA', UMREN: 1, UMREZ: 1, BMSCH: 1, LAR01: 'SETUP', VGE01: 'MIN', VGW01: setup, LAR02: 'MACH', VGE02: 'MIN', VGW02: mach, LAR03: 'LABOUR', VGE03: 'MIN', VGW03: lab, LOANZ: 1, ANZZL: 1, CKSELKZ: 'X' }); });
    db.insert('MKAL', { MATNR: matnr, WERKS: PLANT, VERID: '0001', BDATU: '99991231', ADATU: from, STLAL: '01', STLAN: '1', PLNTY: 'N', PLNNR: N, ALNAL: '01', BESKZ: 'E', BSTMI: 0, BSTMA: OPEN, TEXT1: 'Standard version', PRFG_F: '1', PRFG_R: '1', PRFG_S: '1', PRDAT: '20240401', ALORT: DONE });
    forget(db); const id = pad(top(db, `SELECT MAX(CAST("KALN1" AS INTEGER)) n FROM "MBEW"`) + 1, 12), ctx = new Ctx(sys, 'CK24', creator(c, r, '20240328', 'master'), '20240328', '184000'); db.update('MBEW', { MATNR: matnr, BWKEY: PLANT }, { KALN1: id, KALNR: id }); const e = estimate(ctx, { matnr, werks: PLANT, date: '20240401' }); saveEstimate(ctx, e, { date: '20240401', status: 'FR' }); setPrice(db, matnr, PLANT, p.cost = r2(e.total / e.lot), '20240401');
    if (fert) {
      const list = p.list = r2(Math.round(p.cost * p.gain / 5) * 5); put(sys, 'MLAN', { MATNR: matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1' }); for (const w of ['10', '20', '40']) put(sys, 'MVKE', { MATNR: matnr, VKORG: '1000', VTWEG: w, SKTOF: 'X', MTPOS: 'NORM', DWERK: PLANT, PRODH: '0000100001', KONDM: '01', KTGRM: '03', MVGR1: '001' });
      price(sys, c, r, { kschl: 'PR00', tab: 304, key: { VKORG: '1000', VTWEG: '10', MATNR: matnr, KFRST: '' }, vakey: '100010' + matnr, rows: x.fixed ? [['20240401', '99991231', list]] : [['20240401', '20250331', list], ['20250401', '20260331', r2(list * 1.05)], ['20260401', '99991231', r2(list * 1.1)]], unit: 'EA' });
    }
    K.products.push(p); return p;
  };
  const copy = (t, w, more) => { for (const row of db.select(t, w)) db.insert(t, clean(row, more)); };
  // A work centre like the grinder, with its capacity
  const centre = (arbpl, what, k, by, on) => {
    if (db.count('CRHD', { ARBPL: arbpl, WERKS: PLANT })) throw new Error(`Work centre ${arbpl} is there already`);
    const like = db.one('CRHD', { OBJTY: 'A', ARBPL: 'GRIND-01', WERKS: PLANT }), id = pad(top(db, `SELECT MAX(CAST("OBJID" AS INTEGER)) n FROM "CRHD" WHERE "OBJTY"='A'`) + 1, 8), kap = pad(top(db, `SELECT MAX(CAST("KAPID" AS INTEGER)) n FROM "KAKO"`) + 1, 8), o = { OBJTY: 'A', OBJID: like.OBJID };
    db.insert('CRHD', clean(like, { OBJID: id, ARBPL: arbpl, STAND: arbpl.slice(0, 4), KAPID: kap, BEGDA: on, AEDAT_GRND: on, AENAM_GRND: by })); copy('CRTX', { ...o, SPRAS: 'E' }, { OBJID: id, KTEXT: what, KTEXT_UP: what.toUpperCase(), AEDAT_TEXT: on, AENAM_TEXT: by }); copy('CRCO', o, { OBJID: id, KOSTL: k, BEGDA: on, AEDAT_KOST: on, AENAM_KOST: by }); copy('KAKO', { KAPID: like.KAPID }, { KAPID: kap, NAME: arbpl, AZNOR: 2, AZMAX: 2 }); copy('KAKT', { KAPID: like.KAPID, SPRAS: 'E' }, { KAPID: kap, KTEXT: what }); copy('KAZY', { KAPID: like.KAPID }, { KAPID: kap, ANZHL: 2 }); forget(db); return id;
  };
  /* A machine of the machine shop: work centre, equipment that points to it (ILOA-PPSID), and its maintenance plan. x: { arbpl, text, eqart, value, days (cycle), next (day of the next service), planned (text of the plan) } */
  K.machine = x => {
    const on = addDays('20190401', r.int(0, 1400)), user = sys.users.by.pmmaster.find(u => db.one('USR02', { BNAME: u })?.ERDAT <= on) || sys.users.by.pmmaster[0], ctx = (tcode, d) => new Ctx(sys, tcode, user, d, '110000'), m = sys.master.maintenance, [, group, makers] = TYPES[x.eqart], herst = r.pick(makers.split('/')), id = centre(x.arbpl, x.text, SHOP, user, on);
    const { equnr, iloan } = IE01(ctx('IE01', on), { eqart: x.eqart, text: `${x.text} ${x.arbpl}`, tplnr: `1010-MS-L${r.int(1, 4)}-S0${r.int(1, 3)}`, abckz: '1', ansdt: on, answt: x.value, herst, serge: herst.slice(0, 2).toUpperCase() + on.slice(2, 4) + '-' + r.int(10000, 99999), typbz: x.eqart.slice(0, 3) + '-' + r.pick([125, 180, 220, 280]), invnr: 'INV-' + pad(8000 + (X.machines = (X.machines || 0) + 1), 5), gewrk: m.teams['MNT-MECH'], tidnr: x.arbpl }); db.update('ILOA', { ILOAN: iloan }, { PPSID: id });
    const made = addDays(on, r.int(5, 40)), { warpl } = IP41(ctx('IP41', made), { equnr, text: `${x.planned} ${x.text} ${x.arbpl}`.slice(0, 40), days: x.days, sort: x.planned.toUpperCase().slice(0, 20), stadt: made }), no = Math.max(4, Math.floor(daysBetween(made, x.next) / x.days)); let abnum = no; for (let i = 3; i > 0; i--) { const d = addDays(x.next, -i * x.days); call(ctx('IP30', d), warpl, no - i, d, x.days, { ABRUD: d, ABRNA: 'BATCHUSER', TSABR: 'X', LRMDT: addDays(d, r.int(1, 5)), TSENQ: 'X' }); }
    call(ctx('IP10', made), warpl, abnum, x.next, x.days); db.update('MPLA', { WARPL: warpl }, { ABNUM: abnum }); return { ...x, equnr, warpl, id, group, name: `${x.text} ${x.arbpl}` };
  };
  /* A small cell with a cost centre and a work centre of its own, so that its activity prices are nobody else's. rates: [setup, machine, labour] for one hour in 2024. It is a sender in the monthly assessment like the other shops */
  K.cell = (kostl, text, arbpl, what, rates) => {
    const on = '20190401', by = creator(c, r, on, 'master'), k = pad(kostl, 10); copy('CSKS', { KOSTL: SHOP }, { KOSTL: k, OBJNR: 'KS1000' + k, DATAB: on, ERSDA: '20190322', USNAM: by }); copy('CSKT', { KOSTL: SHOP, SPRAS: 'E' }, { KOSTL: k, KTEXT: text.slice(0, 20), LTEXT: text, MCTXT: text.toUpperCase().slice(0, 20) });
    const n = db.count('SETLEAF', { SETCLASS: '0101', SUBCLASS: '1000', SETNAME: 'RP1000F' }) + 1; db.insert('SETLEAF', { SETCLASS: '0101', SUBCLASS: '1000', SETNAME: 'RP1000F', LINEID: n, VALSIGN: 'I', VALOPTION: 'EQ', VALFROM: k, VALTO: k, SEQNR: n }); for (const s of db.select('T811K', { TAB: 'CE71000', SETKIND: '2', VALMIN: SHOP })) db.insert('T811K', clean(s, { VALMIN: k, POS: pad(db.count('T811K', { TAB: s.TAB, CYCLE: s.CYCLE, SDATE: s.SDATE, SEQNR: s.SEQNR, SETKIND: '2' }) + 1, 4) }));
    centre(arbpl, what, k, by, on);
    const price = (i, y) => Math.round(rates[i] * (1 + .055 * (y - 2024)) / 5) * 5; ['SETUP', 'MACH', 'LABOUR'].forEach((l, i) => { copy('COKL', { OBJNR: `KL1000${SHOP}${l}` }, { OBJNR: `KL1000${k}${l}` }); for (const y of [2023, 2024, 2025, 2026]) copy('COST', { OBJNR: `KL1000${SHOP}${l}`, GJAHR: String(y), WRTTP: '01', VERSN: '000' }, { OBJNR: `KL1000${k}${l}`, ...Object.fromEntries(Array.from({ length: 12 }, (_, m) => pad(m + 1, 3)).flatMap(m => [['TKG' + m, price(i, y)], ['TOG' + m, price(i, y)]])) }); }); forget(db); return { kostl: k, arbpl, price };
  };
  // The stock on the evening before the first day: some lots of parts, a few finished pieces
  K.opening = (text, lots = 1.5) => { for (const p of K.products) { p.stock = p.type === 'HALB' || p.early === 0 ? 0 : Math.ceil(p.lot * .4); for (const { m, n } of p.parts) if (m.v) m.open += n * p.lot * (p.early ?? lots); } for (const m of K.goods) m.shelf = m.open = m.meins === 'EA' ? Math.ceil(m.open) : r3(Math.ceil(m.open * 10) / 10); openingStock(sys, c, [...K.goods.filter(m => m.open > 0).map(m => ({ matnr: m.matnr, menge: m.open, lgort: LINE })), ...K.products.filter(p => p.stock).map(p => ({ matnr: p.matnr, menge: p.stock, lgort: DONE }))], text); };
  return K;
}

// ---------- The work ----------
export const day = (h, n) => addDays(h.c.start, n);
/* n causes over the two years: the first one early, so that a short build has it too, the others spread until `rest` days before the end */
export function spread(h, r, n, first = 16, rest = 200) { const all = daysBetween(h.c.start, h.c.end) - rest - first - 45; return Array.from({ length: n }, (_, i) => day(h, i ? first + 45 + Math.round((i - 1 + .1 + r.next() * .8) * all / Math.max(1, n - 1)) : first)); }
export function works(h, r) {
  const { sys, U } = h, { db } = sys, by = U.by, X = share(sys), B = buying(h, r), S = sale(h, r), { at, ok, store } = B, crew = X.crew ??= crewOf(sys), person = (kostl, d) => { const l = crew(kostl, d, d, d); return l.length ? r.pick(l) : 0; }, hm = m => pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + '00';
  const planner = p => U.planners[(+p.matnr || 0) % U.planners.length], costing = by.costing, W = { ...B, S, by, person, planner };
  // Who repairs: a worker of maintenance who is there that day and still has the hours, or else the one with the least. other: who is on the job already
  W.mechanic = (d, hours, other) => { const hr = sys.master.hr, l = hr.staff.filter(p => p.dept === 'MNT' && /^W/.test(p.persk) && p.pernr !== other && p.hire <= d && !(p.left && p.left <= d) && !hr.isAway(p.pernr, d)); let best; for (const { pernr } of r.shuffle(l).slice(0, 8)) { const n = db.query(`SELECT SUM("ISMNW") n FROM "AFRU" WHERE "MANDT"=? AND "PERNR"=? AND "ISDD"=?`, db.mandt, pernr, d)[0].n || 0; if (n + hours <= 8) return pernr; if (!best || n < best.n) best = { pernr, n }; } return best?.pernr; };
  // Buys what the next lots need. The buyer looks at the book stock, the man at the line at the shelf: whichever is too low counts
  W.cover = (e, p, n, days = r.int(5, 9)) => { for (const { m, n: real, said } of p.parts) { if (!m.v) continue; const book = B.stock(m), soon = m.coming.filter(x => x.day >= e.date).reduce((a, x) => a + x.menge, 0), short = Math.max(real * n * 1.15 - m.shelf, said * n * 1.15 - book) - soon; if (short > 0) W.fetch(e, m, short + Math.max(real, said) * p.lot * (p.reach ?? 1.2), days); } };
  W.fetch = (e, m, need, days = r.int(5, 9), then, found) => { const pack = m.per?.[1] || 1, k = m.per ? Math.ceil(need / pack) : m.meins === 'EA' ? Math.ceil(need / 5) * 5 : Math.ceil(need), menge = k * pack, note = { day: addDays(e.date, days + 6), menge }; m.coming.push(note); B.whole(e, m.v, [{ m, menge: k, ...(m.per && { meins: m.per[0] }) }], days, (f, o) => { m.coming.splice(m.coming.indexOf(note), 1); m.shelf = r3(m.shelf + menge); if (m.chars) W.inspect(f, m, o.got.at(-1), found); then?.(f, o); }); };
  // Results and usage decision on the evening of the receipt. found: { k (the characteristic that is out of its limits), low, high, code, then(e, lot) }
  W.inspect = (e, m, g, found) => at(e.date, f => {
    const a = db.one('QAMB', { MBLNR: g.mblnr, MJAHR: g.mjahr, TYP: '1' }), who = r.pick(by.quality), lot = a?.PRUEFLOS; if (!lot) return X.missing.push(`no inspection lot for ${g.mblnr}`); const own = x => { const s = x.hi - x.lo, mid = (x.hi + x.lo) / 2 + (r.next() - .5) * s * .4, w = s * (.05 + r.next() * .2); return { min: r2(mid - w), max: r2(mid + w), mean: r2(mid) }; };
    if (!ok(f, 'QE51N', who, { prueflos: lot, results: m.chars.map(x => ({ merknr: x.nr, ...(found?.k === x.k ? { min: found.low, max: found.high, mean: r2((found.low + found.high) / 2) } : own(x)) })) })) return;
    const q = db.one('QALS', { PRUEFLOS: lot }); if (ok({ ...f, time: '195500' }, 'QA11', who, { prueflos: lot, code: found?.code || (r.chance(.1) ? 'A2' : 'A'), post: { free: q.LMENGEZUB } })) found?.then?.(f, { lot, charg: q.CHARG, ...g }); }, 17, 19);
  /* One lot from the order to the finished pieces. x: { real (minutes in one piece for each operation: [setup, mach, labour]), slow (days that each operation waits), stop(e, i, go) (something holds up operation i, go(day) goes on), then(e, o) }.
     Every operation is confirmed by itself, the parts go with the first one or with a slip */
  W.lot = (date, p, n, x = {}) => at(date, e => {
    const start = work(h, addDays(e.date, x.wait ?? 3)), o = ok(e, 'CO01', planner(p), { matnr: p.matnr, menge: n, gstrp: start, gltrp: work(h, addDays(start, p.ops.length * 2 + 2)) }); if (!o) return; Object.assign(o, { p, n, start: e.date, begins: start }); W.cover(e, p, n, r.int(1, 2)); x.made?.(e, o); at(start, f => begin(f, o, x, 30), 7, 8); }, 9, 12);
  function begin(e, o, x, tries) {
    const need = missing({ db }, o.rsnum); if (need.length || o.p.parts.some(({ m, n }) => m.v && m.shelf < n * o.n * .98)) { if (tries % 6 === 0) W.cover(e, o.p, o.n, r.int(2, 5)); if (tries) at(addDays(e.date, 1), f => begin(f, o, x, tries - 1), 7, 8); return; }
    if (!ok(e, 'CO02', r.pick(by.scheduler), { aufnr: o.aufnr, release: true, print: true })) return; o.released = e.date; if (!o.p.flush) at(e.date, f => ok(f, 'MB26', store(PLANT), { aufnr: o.aufnr, budat: f.date }), 9, 11); at(addDays(e.date, o.p.flush ? 0 : 1), f => step(f, o, x, 0, o.n), 14, 20);
  }
  function step(e, o, x, i, n) {
    const go = d => at(d, f => run(f, o, x, i, n), 14, 20); if (x.stop && x.stop(e, i, go, o)) return; run(e, o, x, i, n); }
  function run(e, o, x, i, n) {
    const op = o.route[i], end = i === o.route.length - 1, t = (x.real || o.p.ops)[i].slice(-3), share = r.int(94, 107) / 100, mins = [t[0], t[1] * n, t[2] * n].map(m => Math.round(m * share * 10) / 10), until = Math.max(400, +e.time.slice(0, 2) * 60 + +e.time.slice(2, 4) - r.int(2, 9)), pernr = person(op.centre.kostl, e.date) || person(ASSEMBLY, e.date);
    if (!ok(e, 'CO11N', r.pick(by.operator), { aufnr: o.aufnr, vornr: op.VORNR, lmnga: n, xmnga: 0, final: true, budat: e.date, mins, times: [{ from: e.date, at: hm(Math.max(360, until - Math.max(5, Math.min(300, Math.ceil(mins[2]))))), to: e.date, until: hm(until), pernr, crew: 1, good: n, bad: 0 }] })) return;
    if (!i && o.p.flush) for (const { m, n: real } of o.p.parts) m.shelf = r3(m.shelf - real * n); if (!end) return at(addDays(e.date, (x.slow || 0) + r.int(1, 2)), f => step(f, o, x, i + 1, n), 14, 20);
    if (!o.p.flush) for (const { m, n: real } of o.p.parts) m.shelf = r3(m.shelf - real * n);
    at(addDays(e.date, 1), f => { const g = ok(f, 'MIGO_GO', store(PLANT), { aufnr: o.aufnr, menge: n, budat: f.date, final: true }); if (!g) return; o.p.stock += n; at(addDays(f.date, r.int(2, 5)), k => ok(k, 'COHV', planner(o.p), { orders: [o.aufnr], action: 'teco' }) && at(addDays(k.date, 48), y => shut(y, o, 4))); x.then?.(f, o); }, 10, 13);
  }
  const shut = (e, o, tries) => { if (isStatus(db, 'OR' + o.aufnr, 'I0046')) return; if (!balance(db, 'OR' + o.aufnr)) return ok(e, 'COHV', costing[0], { orders: [o.aufnr], action: 'close' }); if (tries) at(addDays(e.date, 31), f => shut(f, o, tries - 1)); };
  // Sells pieces that are there. Gives false when they aren't
  W.sell = (e, x, p, n, { unpaid, ...more } = {}, then) => { n = Math.min(n, p.stock); if (n < 1) return false; p.stock -= n; S.order(addDays(e.date, r.int(1, 4)), x, [{ matnr: p.matnr, menge: n }], more, (f, o) => { o.p = p; o.n = n; S.ship(f, o, r.int(2, 5), (g, o) => S.bill(g, o, (k, o) => { if (!unpaid) S.pay(k, o, r.int(24, 41)); then?.(k, o); })); }); return true; };
  // A credit memo is taken off the bill when the customer pays, or cleared against it when nothing is left to pay
  W.settle = (d, o, vf) => at(d, e => { const a = S.open(o.x.kunnr, o.vf), b = db.select('BSID', { BUKRS: '1000', KUNNR: o.x.kunnr, BELNR: vf, SHKZG: 'H' }, { limit: 1 })[0]; if (!a || !b) return; const items = [a, b].map(x => ({ belnr: x.BELNR, gjahr: x.GJAHR, buzei: x.BUZEI })), amount = r2(a.WRBTR - b.WRBTR); ok(e, amount > 0 ? 'F-28' : 'F-32', S.cashier(o.x), { bukrs: '1000', kunnr: o.x.kunnr, budat: e.date, ...(amount > 0 ? { bldat: e.date, amount, xblnr: o.vf } : {}), items }); }, 11, 16);
  // Lifts the block of a credit or return request, bills it the same day, before the billing run of the evening does, and settles it with the bill of the order
  W.credit = (d, o, vbeln, then) => at(d, g => { if (!ok(g, 'VA02', S.biller(o.x), { vbeln, faksk: '' })) return; at(g.date, y => { const c = ok(y, 'VF01', S.biller(o.x), { vbeln }); if (c) { W.settle(addDays(y.date, r.int(3, 18)), o, c.vbeln); then?.(y, c); } }, 16, 18); }, 10, 15);
  // A count: list in the morning, count at noon, differences the day after. q(m) is what lies on the shelf
  W.count = (date, list, q, then, text = 'Line store') => at(date, e => {
    const d = ok(e, 'MI01', by.stock[0], { werks: PLANT, lgort: LINE, gidat: e.date, invnu: `LS${e.date.slice(2, 6)}`, text: `${text} ${e.date.slice(4, 6)}/${e.date.slice(0, 4)}`, items: list.map(m => ({ matnr: m.matnr })) }); if (!d) return; const k = { iblnr: d.iblnr, gjahr: d.gjahr };
    at(e.date, f => { const rows = db.select('ISEG', { IBLNR: k.iblnr, GJAHR: k.gjahr }, { order: 'ZEILI' }), of = new Map(list.map(m => [m.matnr, m])); if (!ok(f, 'MI04', r.pick(sys.master.logistics?.notes?.counters || by.counter), { ...k, zldat: f.date, items: rows.map(i => { const m = of.get(i.MATNR), n = Math.max(0, q(m)); return { zeili: i.ZEILI, menge: m.meins === 'EA' ? Math.round(n) : r3(n) }; }) })) return;
      at(addDays(f.date, 1), g => ok(g, 'MI07', by.stock[0], { ...k, budat: g.date }) && then?.(g, k), 9, 11); }, 12, 13); }, 8, 9);
  // Cost estimate, mark and release on a costing date that nobody else uses, because CK24 takes all estimates of a date. Those of single customer orders (another costing type, nearly every day) don't count. The last days before 1 April belong to the yearly costing
  W.cost = (date, p, then) => at(date, e => { const d = e.date; if (X.days.has(d) || (d.slice(4) > '0320' && d.slice(4) < '0402') || db.count('KEKO', { WERKS: PLANT, KALKA: '01', KADKY: d }) || +d.slice(6) > 27) return W.cost(addDays(+d.slice(6) > 27 ? addDays(d.slice(0, 6) + '28', 5) : d, 1), p, then); X.days.add(d); const u = costing[0]; for (const q of [p].flat()) if (!ok(e, 'CK11N', U.batch, { matnr: q.matnr, date: d })) return;
    if (ok(e, 'CK24', u, { date: d, action: 'mark' }) && ok({ ...e, time: '173000' }, 'CK24', u, { date: d, action: 'release' })) { for (const q of [p].flat()) q.cost = db.one('MBEW', { MATNR: q.matnr, BWKEY: PLANT, BWTAR: '' }).STPRS; then?.(e); } }, 15, 16);
  return W;
}

// ---------- The answer key ----------
export function reader(sys) {
  const { db } = sys, q = (s, ...a) => db.query(s, ...a), R = { db, q };
  R.push = (kind, sub, key, chain, amount, fact, note) => sys.truth.push({ kind, sub, key, chain: [...new Set(chain.filter(Boolean))].slice(0, 40), ...(amount !== undefined && { amount: r2(Math.abs(amount)) }), fact, ...(note && { note }) });
  R.decoy = (kind, sub, key, fact, note = 'nothing to do') => sys.truth.push({ kind: kind + '_DECOY', sub, key, fact, note });
  R.books = (awtyp, awkey) => { const b = db.select('BKPF', { AWTYP: awtyp, AWKEY: awkey }, { fields: ['BUKRS', 'BELNR', 'GJAHR', 'BUDAT'], limit: 1 })[0]; return b && { day: b.BUDAT, step: `BKPF:${b.BUKRS}/${b.BELNR}/${b.GJAHR}` }; };
  // Changes of one field, oldest first: { id, nr, day, time, user, key, old, now }
  R.changes = (klass, tab, field) => q(`SELECT h."OBJECTID" id,h."CHANGENR" nr,h."UDATE" day,h."UTIME" time,h."USERNAME" user,h."TCODE" tcode,p."TABKEY" "key",p."VALUE_OLD" o,p."VALUE_NEW" n FROM "CDHDR" h JOIN "CDPOS" p ON p."MANDANT"=h."MANDANT" AND p."OBJECTCLAS"=h."OBJECTCLAS" AND p."OBJECTID"=h."OBJECTID" AND p."CHANGENR"=h."CHANGENR" WHERE h."MANDANT"='800' AND h."OBJECTCLAS"=? AND p."TABNAME"=? AND p."FNAME"=? AND h."UDATE">='20241201' ORDER BY h."UDATE",h."UTIME",h."CHANGENR"`, klass, tab, field).map(x => ({ ...x, old: +x.o, now: +x.n }));
  // Orders of a material: { a, day (created), out (parts taken or first confirmation), n, done, rsnum }
  R.orders = matnr => q(`SELECT p."AUFNR" a,u."ERDAT" day,k."GSTRI" began,k."GLTRP" due,k."GLTRI" ended,p."WEMNG" n,p."PSMNG" want,k."RSNUM" rsnum,k."AUFPL" aufpl,p."LTRMI" got,u."IDAT2" teco FROM "AFPO" p JOIN "AUFK" u ON u."MANDT"=p."MANDT" AND u."AUFNR"=p."AUFNR" JOIN "AFKO" k ON k."MANDT"=p."MANDT" AND k."AUFNR"=p."AUFNR" WHERE p."MATNR"=? AND u."AUTYP"='10' ORDER BY u."ERDAT",p."AUFNR"`, matnr);
  // What the settlement moved to price differences, by order: [{ a, day, value, step }]
  let settled; R.settled = a => { if (!settled) { settled = new Map(); for (const x of q(`SELECT s."OBJNR" o,s."BELNR" b,b."BELNR" f,b."GJAHR" g,b."BUDAT" d,CASE i."SHKZG" WHEN 'S' THEN i."DMBTR" ELSE -i."DMBTR" END v FROM "AUAK" s JOIN "BKPF" b ON b."MANDT"=s."MANDT" AND b."AWTYP"='AUAK' AND b."AWKEY"=s."BELNR" JOIN "BSEG" i ON i."MANDT"=b."MANDT" AND i."BUKRS"=b."BUKRS" AND i."BELNR"=b."BELNR" AND i."GJAHR"=b."GJAHR" AND i."BUZEI"='001' ORDER BY b."BUDAT",b."BELNR"`)) { const k = x.o.slice(2); if (!settled.has(k)) settled.set(k, []); settled.get(k).push({ a: k, day: x.d, value: x.v, step: `BKPF:1000/${x.f}/${x.g}` }); } } return settled.get(a) || []; };
  // Released cost estimates of a material, with the price for one piece and the document of the new valuation
  R.costings = matnr => q(`SELECT k."KALNR" n,k."KALKA" a,k."KADKY" d,k."FREIDAT" day,k."LOSGR" lot,k."FEH_STA" s,k."CPUDT" made,b."STPRS" now FROM "KEKO" k JOIN "MBEW" b ON b."MANDT"=k."MANDT" AND b."MATNR"=k."MATNR" AND b."BWKEY"=k."WERKS" AND b."BWTAR"='' WHERE k."MATNR"=? AND k."WERKS"='1010' AND k."KALKA"='01' ORDER BY k."KADKY"`, matnr).map(k => { const p = db.select('KEPH', { BZOBJ: '0', KALNR: k.n, KALKA: k.a, KADKY: k.d, KKZST: '' }, { limit: 1 })[0]; return { ...k, price: r2(Array.from({ length: 7 }, (_, i) => p['KST' + pad(i + 1, 3)]).reduce((x, y) => x + y, 0) / k.lot), step: `KEKO:0/${k.n}/${k.a}/${k.d}` }; });
  R.revalued = (matnr, d) => { const x = q(`SELECT b."BELNR" b,b."GJAHR" g FROM "BKPF" b JOIN "BSEG" s ON s."MANDT"=b."MANDT" AND s."BUKRS"=b."BUKRS" AND s."BELNR"=b."BELNR" AND s."GJAHR"=b."GJAHR" WHERE b."MANDT"='800' AND b."BUKRS"='1000' AND b."BLART"='PR' AND b."BUDAT"=? AND s."MATNR"=? LIMIT 1`, d, matnr)[0]; return x && `BKPF:1000/${x.b}/${x.g}`; };
  // Bills for a material: [{ v, d, n, net, cost }]
  R.bills = matnr => q(`SELECT k."VBELN" v,k."FKDAT" d,p."FKIMG" n,p."NETWR" net,p."WAVWR" cost,k."VBTYP" t,p."VGBEL" l,p."AUBEL" o FROM "VBRP" p JOIN "VBRK" k ON k."MANDT"=p."MANDT" AND k."VBELN"=p."VBELN" WHERE p."MANDT"='800' AND p."MATNR"=? AND k."FKSTO"='' ORDER BY k."FKDAT",k."VBELN"`, matnr);
  // Posted count differences of a part, oldest first: { i, g, z, day, book, counted, value, mat, fi }
  R.counts = matnr => q(`SELECT i."IBLNR" i,i."GJAHR" g,i."ZEILI" z,i."BUDAT" bd,i."ZLDAT" day,i."BUCHM" book,i."MENGE" counted,i."MBLNR" m,i."MJAHR" y,s."DMBTR" v,s."SHKZG" k FROM "ISEG" i LEFT JOIN "MSEG" s ON s."MANDT"=i."MANDT" AND s."MBLNR"=i."MBLNR" AND s."MJAHR"=i."MJAHR" AND s."MATNR"=i."MATNR" WHERE i."MANDT"='800' AND i."MATNR"=? AND i."WERKS"='1010' AND i."XLOEK"='' AND i."XNZAE"='' AND i."XDIFF"='X' ORDER BY i."ZLDAT",i."IBLNR"`, matnr).map(x => ({ ...x, value: x.k === 'H' ? -(x.v || 0) : x.v || 0, step: `ISEG:${x.i}/${x.g}/${x.z}`, mat: +x.m ? `MKPF:${x.m}/${x.y}` : '', fi: +x.m ? R.books('MKPF', x.m + x.y)?.step : '' }));
  return R;
}
export const tables = ['T001L'];
