// Row 09, production, projects, maintenance: rework, scrap and by-products on own orders. Edge cases: a parts list changed while the order was running, orders closed before the pieces were received, hours booked twice.
import { Ctx } from '../../core/system.js';
import { addDays, daysBetween, fiscal, pad, r2, r3, sum } from '../../core/util.js';
import { LABOUR } from '../maintenance/settings.js';
import { IW41 } from '../maintenance/plant.js';
import { balance, isStatus } from '../co.js';
import { creator } from '../sales/late.js';
import { activityTotals } from '../production/closing.js';
import { estimate, saveEstimate, setPrice } from '../production/costing.js';
import { numbered } from '../production/master.js';
import { missing } from '../production/orders.js';
import { closeNow } from '../production/periods.js';
import { REASONS } from '../production/settings.js';
import { crewOf } from '../production/shop.js';
import { forget } from '../production/structure.js';
import { inBuild } from './own.js';
import { openingStock } from './trade.js';
import { buying, material, offer, vendor } from './supply.js';

const PLANT = '1010', SHOP = '0000101100', OPEN = 99999999, LOST = REASONS.filter(x => x[0] < '0100').map(x => x[0]), AGAIN = REASONS.filter(x => x[0] > '0100').map(x => x[0]);
/* Clamps and stops for the fixtures of the machine shop, made in small lots. Each is cut from a bar, which leaves turnings, and has one bought part that the engineers have changed since.
   text, net weight, bar and kilos of it, versions of the bought part with price and number, pieces in a month, operations: [work centre, text, set-up, machine, labour minutes] */
const PARTS = [
  ['Clamping jaw 60 mm', 1.9, 0, 2.4, [['Cylinder screw M8 x 30 for jaw', 9], ['Cylinder screw M8 x 35 for jaw', 10.5], ['Cylinder screw M8 x 35 A2 for jaw', 16]], 2, 40, [['SAW-01', 'Saw to length', 20, 1.5, 2], ['MILL-01', 'Mill the clamping face', 35, 6, 6.5], ['GRIND-01', 'Deburr and mark', 5, 1, 3]]],
  ['Locating block with pin', 1.1, 1, 1.5, [['Dowel pin 8 x 24', 7], ['Dowel pin 8 x 28', 7.8], ['Dowel pin 8 x 28 hardened', 12]], 2, 50, [['SAW-01', 'Saw to length', 20, 1, 1.5], ['DRILL-01', 'Drill and ream', 25, 5, 5.5], ['GRIND-01', 'Deburr and press pins in', 5, 1, 4]]],
  ['Support rail 400 mm', 2.9, 0, 3.6, [['Threaded insert M10', 22], ['Threaded insert M10 long', 27], ['Threaded insert M10 zinc plated', 25]], 4, 24, [['SAW-01', 'Saw to length', 20, 2, 2.5], ['MILL-02', 'Mill slots', 45, 11, 11.5], ['GRIND-01', 'Deburr and set inserts', 5, 1, 6]]],
  ['Stop lever for drill jig', .8, 1, 1.2, [['Spring pin 6 x 30', 4.5], ['Spring pin 6 x 36', 5.2], ['Spring pin 6 x 36 A2', 8.4]], 1, 45, [['SAW-01', 'Saw to length', 20, 1, 1.5], ['MILL-01', 'Mill the shape', 40, 7, 7.5], ['GRIND-01', 'Deburr and fit the pin', 5, 1, 3]]],
];
const most = (db, sql) => +(db.query(sql)[0].n || 0);

// A test build may leave out an area (ECC_AREAS). Its part of this row is then left out too. In a full build missing master data stops the build.
const FACTORY = inBuild('production'), REPAIRS = inBuild('maintenance');
export function master(sys, c) {
  if (!FACTORY) return;
  const { db } = sys, r = sys.rng.fork('edges/09/master'), X = sys.edges.shop = {}, P = sys.master.production, near = v => r2(v * r.int(95, 107) / 100), buy = (v, x) => { const m = material(sys, c, r, { matkl: '01003', ...x, price: near(x.price) }); offer(sys, c, r, v, m, m.price); m.v = v; m.free = 0; return m; };
  const steel = vendor(sys, c, r, { trade: 'Steel Traders' }), screws = vendor(sys, c, r, { trade: 'Fastener House' }); X.bars = [['Flat steel 60 x 20 C45 for fixtures', 79], ['Flat steel 40 x 16 C45 for fixtures', 76]].map(([txt, price]) => buy(steel, { txt, price, meins: 'KG', matkl: '01001', hsn: '7214' }));
  const like = db.one('MARC', { MATNR: P.semi.find(s => s.level === 2).x.matnr, WERKS: PLANT }), semi = db.one('MBEW', { MATNR: like.MATNR, BWKEY: PLANT, BWTAR: '' }), centre = Object.fromEntries(P.centres.map(x => [x.arbpl, x])), ctx = new Ctx(sys, 'CK24', creator(c, r, '20240328', 'master'), '20240328', '184000'), clean = (row, more) => { const { MANDT, ...x } = row; return { ...x, ...more }; };
  let stlnr = most(db, `SELECT MAX(CAST("STLNR" AS INTEGER)) n FROM "STZU" WHERE "STLTY"='M'`), plnnr = most(db, `SELECT MAX(CAST("PLNNR" AS INTEGER)) n FROM "PLKO" WHERE "PLNTY"='N'`), kalnr = most(db, `SELECT MAX(CAST("KALN1" AS INTEGER)) n FROM "MBEW"`);
  X.parts = PARTS.map(([txt, kg, bar, cut, fix, n, lot, ops]) => {
    const { matnr, erdat: on } = numbered(db, 70001000, '04', addDays('20190114', r.int(0, 1400))), by = creator(c, r, on, 'master'), gross = r3(kg * 1.04), now = { LFGJA: semi.LFGJA, LFMON: semi.LFMON }, p = { matnr, txt, werks: PLANT, lgort: '0001', meins: 'EA', lot, n, cut, bar: X.bars[bar], fix: fix.map(([t, price]) => buy(screws, { txt: t, price, kg: .02, hsn: '7318' })), use: lot };
    db.insert('MARA', { MATNR: matnr, ERSDA: on, ERNAM: by, VPSTA: 'KEDLB', PSTAT: 'KEDLB', MTART: 'HALB', MBRSH: 'M', MATKL: '07002', MEINS: 'EA', BRGEW: gross, NTGEW: kg, GEWEI: 'KG', DISST: '002' }); db.insert('MAKT', { MATNR: matnr, SPRAS: 'E', MAKTX: txt, MAKTG: txt.toUpperCase() }); db.insert('MARM', { MATNR: matnr, MEINH: 'EA', UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: 'KG' });
    db.insert('MARC', clean(like, { MATNR: matnr, DISMM: 'ND', DISLS: '', LOSGR: lot, MAABC: 'C', MMSTA: '', MMSTD: '', NCOST: '', RGEKZ: '', RWPRO: '', EISBE: 0, INSMK: '', LVORM: '', LGPRO: '0001', ...now })); db.insert('MARD', { MATNR: matnr, WERKS: PLANT, LGORT: '0001', PSTAT: 'L', ERSDA: on, ...now, LGPBE: `T-${pad(r.int(1, 12), 2)}-${r.int(1, 6)}` });
    db.insert('MBEW', { MATNR: matnr, BWKEY: PLANT, BWTAR: '', VPRSV: 'S', PEINH: 1, BKLAS: '7900', ...now, PSTAT: 'B', LAEPR: '20240401', EKALR: 'X', HKMAT: 'X' });
    // Parts list: bar, bought part, and what is left as turnings with a negative quantity
    const B = p.stlnr = pad(++stlnr, 8), from = addDays(on, r.int(1, 9)), who = { DATUV: from, ANDAT: from, ANNAM: creator(c, r, from, 'planner') }; db.insert('STZU', { STLTY: 'M', STLNR: B, STLAN: '1', WRKAN: PLANT, STLDT: from, ZTEXT: txt }); db.insert('MAST', { MATNR: matnr, WERKS: PLANT, STLAN: '1', STLNR: B, STLAL: '01', ANDAT: from, ANNAM: who.ANNAM });
    db.insert('STKO', { STLTY: 'M', STLNR: B, STLAL: '01', STKOZ: 1, ...who, BMEIN: 'EA', BMENG: 1, STKTX: txt, STLST: '01', WRKAN: PLANT }); [[p.bar.matnr, 'KG', cut, '0010'], [p.fix[0].matnr, 'EA', n, '0020'], [P.waste[0], 'KG', -r3(cut - gross), '0990']].forEach(([IDNRK, MEINS, MENGE, POSNR], i) => { db.insert('STPO', { STLTY: 'M', STLNR: B, STLKN: i + 1, STPOZ: i + 1, ...who, IDNRK, POSTP: 'L', POSNR, MEINS, MENGE, SANFE: 'X', SANKA: 'X', POTX1: MENGE < 0 ? 'By-product' : '' }); db.insert('STAS', { STLTY: 'M', STLNR: B, STLAL: '01', STLKN: i + 1, STASZ: i + 1, ...who }); });
    // Routing and production version
    const N = p.plnnr = String(++plnnr), T = { PLNTY: 'N', PLNNR: N }; db.insert('PLKO', { ...T, PLNAL: '01', ZAEHL: 1, ...who, VERWE: '1', WERKS: PLANT, STATU: '4', PLNME: 'EA', LOSVN: 0, LOSBS: OPEN, VAGRP: '002', KTEXT: txt }); db.insert('MAPL', { MATNR: matnr, WERKS: PLANT, ...T, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, ...who });
    ops.forEach(([w, t, setup, mach, lab], i) => { db.insert('PLAS', { ...T, PLNAL: '01', PLNFL: '000000', PLNKN: i + 1, ZAEHL: i + 1, ...who }); db.insert('PLPO', { ...T, PLNKN: i + 1, ZAEHL: i + 1, ...who, VORNR: pad((i + 1) * 10, 4), STEUS: 'PP01', ARBID: centre[w].id, OBJTY: 'A', WERKS: PLANT, LTXA1: t, MEINH: 'EA', UMREN: 1, UMREZ: 1, BMSCH: 1, LAR01: 'SETUP', VGE01: 'MIN', VGW01: setup, LAR02: 'MACH', VGE02: 'MIN', VGW02: mach, LAR03: 'LABOUR', VGE03: 'MIN', VGW03: lab, LOANZ: 1, ANZZL: 1, CKSELKZ: 'X' }); });
    db.insert('MKAL', { MATNR: matnr, WERKS: PLANT, VERID: '0001', BDATU: '99991231', ADATU: from, STLAL: '01', STLAN: '1', PLNTY: 'N', PLNNR: N, ALNAL: '01', BESKZ: 'E', BSTMI: 0, BSTMA: OPEN, TEXT1: 'Standard version', PRFG_F: '1', PRFG_R: '1', PRFG_S: '1', PRDAT: '20240401', ALORT: '0001' });
    // Standard price from a cost estimate
    forget(db); const id = pad(++kalnr, 12); db.update('MBEW', { MATNR: matnr, BWKEY: PLANT }, { KALN1: id, KALNR: id }); const e = estimate(ctx, { matnr, werks: PLANT, date: '20240401' }); saveEstimate(ctx, e, { date: '20240401', status: 'FR' }); setPrice(db, matnr, PLANT, p.price = r2(e.total / e.lot), '20240401'); return p;
  }); forget(db);
}

const need = (p, k) => [[p.bar, r3(p.lot * p.cut)], [k, p.lot * p.n]];
export function opening(sys, c) {
  if (!FACTORY) return;
  const X = sys.edges.shop, items = X.parts.map(p => ({ matnr: p.matnr, menge: Math.ceil(p.lot * .8) })); for (const p of X.parts) for (const [m, n] of need(p, p.fix[0])) m.free += n * 2.2; // enough for the first two lots
  openingStock(sys, c, [...items, ...[...X.bars, ...X.parts.map(p => p.fix[0])].map(m => ({ matnr: m.matnr, menge: m.free = Math.ceil(m.free) }))].map(i => ({ ...i, lgort: '0001' })), 'Stock fixture parts');
}

export function history(h) { if (FACTORY) lotsOf(h); if (REPAIRS) jobsOf(h); }
function lotsOf(h) {
  const { sys, c, rng: r, U, last, q } = h, { db } = sys, X = sys.edges.shop, B = buying(h, r), { at, ok, store } = B, by = U.by, day = n => addDays(c.start, n), days = daysBetween(c.start, c.end), months = Math.floor(days / 30.4), crewAt = crewOf(sys), person = (kostl, d) => { const l = crewAt(kostl, d, d, d); return l.length ? r.pick(l) : 0; };

  // ---- What happens to which lot. A lot is a part and a month
  const lots = X.parts.flatMap((p, i) => Array.from({ length: months - 1 }, (_, k) => ({ p, i, k, key: i + '/' + k }))), take = (n, f) => { const out = r.shuffle(lots.filter(x => !x.way && f(x))).slice(0, n); return out; };
  const changes = []; for (const p of r.shuffle(X.parts)) for (const [a, b] of [[3, 10], [13, months - 5]]) { const k = r.int(a, b), x = lots.find(x => x.p === p && x.k === k); if (x) changes.push(x); } // each bought part was replaced twice in two years
  const running = r.int(5, 6); r.shuffle(changes).forEach((x, n) => { x.way = n < running ? 'running' : n < 8 ? 'reread' : 'before'; }); for (const p of X.parts) lots.filter(x => x.p === p && ['running', 'reread', 'before'].includes(x.way)).sort((a, b) => a.k - b.k).forEach((x, n) => { x.to = p.fix[n + 1]; });
  for (const x of take(r.int(5, 7), x => x.k > 1)) x.way = 'early'; for (const x of take(r.int(2, 3), x => x.k > 1)) x.way = 'half'; for (const x of take(r.int(3, 5), x => x.k > 1)) x.way = 'short';

  for (const x of lots) { const { p, k, way } = x, start = day(Math.round(k * 30.4) + 8 + x.i * 6), old = p.fix[lots.filter(y => y.p === p && y.to && y.k < k).length], uses = way === 'reread' || way === 'before' ? x.to : old;
    // What the lot needs is ordered in time, a bit more than that
    at(addDays(start, -17), e => { for (const [m, n] of need(p, uses)) { if (m.free < n) { const menge = Math.ceil(n * (m.meins === 'KG' ? 2.1 : 1.3) - m.free); m.free += menge; B.whole(e, m.v, [{ m, menge }], r.int(6, 10)); } m.free = r3(m.free - n); } });
    const change = e => { const who = by.engineer[0], n = ok(e, 'CC01', who, { text: `${p.txt.split(" ").slice(0, 2).join(" ")}: other part`, reason: r.pick(['Came loose in use', 'Old part no longer sold', 'Longer part holds better', 'Asked for by the machine shop']), datuv: e.date }); return n && ok({ ...e, time: later(e.time, 6) }, 'CS02', who, { matnr: p.matnr, idnrk: old.matnr, to: x.to.matnr, menge: p.n, aennr: n.aennr }); };
    if (way === 'before') at(addDays(start, -6), change);
    at(addDays(start, -3), e => { const o = ok(e, 'CO01', U.planners[x.i % U.planners.length], { matnr: p.matnr, menge: p.lot, gstrp: start, gltrp: addDays(start, 9) }); if (!o) return; let node;
      if (way === 'reread') { at(addDays(e.date, 1), f => { node = change(f); }, 9, 11); at(addDays(e.date, 1), f => node && ok(f, 'CO02', U.planners[x.i % U.planners.length], { aufnr: o.aufnr, exchange: { from: old.matnr, to: x.to.matnr, menge: p.n, node: node.node } }), 13, 16); }
      at(start > addDays(e.date, 1) ? start : addDays(e.date, 2), f => begin(f, o, x, 25, change), 7, 8); });
    for (const w of [13, 20, 27, 34]) at(addDays(start, w), e => { const have = B.stock(p); if (have >= 1) B.use(e, p, Math.min(have, Math.max(1, p.lot / 4 * r.int(85, 112) / 100)), SHOP); }, 8, 16);
  }
  const hm = m => pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + '00';
  function begin(e, o, x, tries, change) {
    const who = r.pick(by.scheduler); if (missing({ db }, o.rsnum).length) { if (tries) at(addDays(e.date, 1), f => begin(f, o, x, tries - 1, change), 7, 8); return; }
    if (!ok(e, 'CO02', who, { aufnr: o.aufnr, release: true, print: true })) return; x.part = x.way === 'short' ? r.int(55, 75) / 100 : 1; // a bar was bad, so only a part of the lot is made
    at(e.date, f => ok(f, 'MB26', store(PLANT), { aufnr: o.aufnr, budat: f.date, share: x.part }) && at(addDays(f.date, 1), g => work(g, o, x, 0, x.p.lot), 14, 20), 10, 13);
    if (x.way === 'running') at(addDays(e.date, 2), change, 9, 12);
  }
  // One operation a day or two. Some pieces are lost, some come back at the last one and are done again
  function work(e, o, x, i, n) {
    const end = i === o.ops - 1, op = o.route[i], bad = r.chance(.22) ? r.int(1, Math.max(1, Math.round(n * .06))) : 0, again = end && r.chance(.3) ? r.int(1, Math.max(1, Math.round(n * .12))) : 0, some = x.way === 'short' && i === 0 ? Math.ceil(n * x.part) : n, good = some - bad - again, share = r.int(90, 112) / 100;
    const t = (f, m) => { const until = Math.max(375, +f.time.slice(0, 2) * 60 + +f.time.slice(2, 4) - r.int(2, 9)); return { from: f.date, at: hm(Math.max(360, until - Math.max(5, Math.ceil(m)))), to: f.date, until: hm(until), pernr: person(op.centre.kostl, f.date), crew: 1 }; }, who = r.pick(by.operator), base = { aufnr: o.aufnr, vornr: op.VORNR };
    if (!ok(e, 'CO11N', who, { ...base, lmnga: good, xmnga: bad, rmnga: again, final: !again, budat: e.date, share, ...((bad || again) && { grund: bad ? r.pick(LOST) : r.pick(AGAIN) }), times: [{ ...t(e, some * op.VGW03 * share), good, bad }] })) return;
    if (!end) return at(addDays(e.date, r.int(1, 2)), f => work(f, o, x, i + 1, good), 14, 20); if (!again) return done(e, o, x, good, good + bad);
    at(addDays(e.date, 1), f => { const m = Math.round(again * op.VGW03 * r.int(80, 160)) / 100; if (ok(f, 'CO11N', who, { ...base, lmnga: again, final: true, budat: f.date, text: 'Rework', mins: [0, Math.round(again * op.VGW02 * 5) / 10, m], times: [{ ...t(f, m), good: again, bad: 0 }] })) done(f, o, x, good + again, good + bad + again); }, 9, 13);
  }
  // Pieces to the store, turnings to the yard, order completed. In the odd cases somebody completes it before the store has booked everything
  function done(e, o, x, n, made) {
    const { way } = x, teco = (d, a, b) => at(d, f => { if (isStatus(db, 'OR' + o.aufnr, 'I0045')) return; ok(f, 'COHV', U.planners[x.i % U.planners.length], { orders: [o.aufnr], action: 'teco' }); at(addDays(f.date, 48), g => shut(g, o, 4)); }, a, b), part = way === 'half' ? Math.max(1, Math.floor(n * r.int(40, 70) / 100)) : n;
    at(addDays(e.date, 1), f => ok(f, 'MB26', store(PLANT), { aufnr: o.aufnr, byproducts: true, budat: f.date, share: Math.min(1.2, made / x.p.lot * r.int(88, 108) / 100) }), 8, 9);
    if (way === 'early') return teco(addDays(e.date, 1), 10, 12);
    at(addDays(e.date, 1), f => { ok(f, 'MIGO_GO', store(PLANT), { aufnr: o.aufnr, menge: part, budat: f.date, final: way !== 'half' }); teco(addDays(f.date, way === 'half' ? 1 : r.int(3, 7)), 9, 16); }, 10, 14);
  }
  const shut = (e, o, tries) => { if (!balance(db, 'OR' + o.aufnr)) return ok(e, 'COHV', by.costing[0], { orders: [o.aufnr], action: 'close' }); if (tries) at(addDays(e.date, 31), f => shut(f, o, tries - 1)); };

  // ---- The month end of production, and the stock of the last month. Where production works, it does this itself
  const alone = () => !sys.master.production.seen; for (let d = addDays(c.start, 1); d <= last; d = addDays(d, 1)) if (d.slice(6) === '01') ['CO43', 'KKAO', 'KKS1', 'CO88'].forEach((t, i) => q.push(d, `0${2 + (i >> 1)}${i % 2 ? 40 : 10}30`, e => alone() && h.run(e, t, U.batch, { budat: addDays(d, -1) })));
  q.push(last, '235958', () => { if (!alone()) return; const f = fiscal(last), end = () => { closeNow(db); activityTotals(db, f.gjahr, f.monat); }; sys.inLuw ? end() : sys.batch(end); });

}
function later(t, min) { const m = Math.min(1439, +t.slice(0, 2) * 60 + +t.slice(2, 4) + min); return pad(Math.floor(m / 60), 2) + pad(m % 60, 2) + t.slice(4); }
// Jobs of maintenance: their hours, and who hands them in
function jobsOf(h) {
  const { sys, c, rng, U, last, q } = h, r = rng.fork('jobs'), { db } = sys, { at, ok } = buying(h, r), by = U.by, day = n => addDays(c.start, n), days = daysBetween(c.start, c.end), months = Math.floor(days / 30.4);
  // ---- Small jobs of maintenance. Some workers write their hours on the time sheet, which goes to the orders at night, others have them typed in
  const { equipment } = sys.master.maintenance, hr = sys.master.hr, tools = equipment.filter(e => !e.off && e.werks === PLANT), techs = by.pmtech.slice(0, -1), JOBS = ['Adjust guides and lubricate', 'Clean coolant tank', 'Check and tighten drive belt', 'Align spindle', 'Change filter mats', 'Repair guard door', 'Check hydraulic hoses', 'Replace proximity switch', 'Adjust limit switches', 'Clean control cabinet'];
  const hoursOf = (p, d) => db.query(`SELECT SUM("ISMNW") n FROM "AFRU" WHERE "MANDT"=? AND "PERNR"=? AND "ISDD"=?`, db.mandt, p, d)[0].n || 0, hand = (d, hours) => { const l = hr.staff.filter(p => p.dept === 'MNT' && /^W/.test(p.persk) && p.hire <= d && !(p.left && p.left <= d) && !hr.isAway(p.pernr, d)); let best; for (const p of r.shuffle(l).slice(0, 8)) { const n = hoursOf(p.pernr, d); if (n + hours <= 8) return p.pernr; if (!best || n < best.n) best = { p: p.pernr, n }; } return best?.p; };
  const count = Math.round(months * 2.6), jobs = Array.from({ length: count }, (_, i) => ({ on: day(5 + Math.round(i * (days - 30) / count) + r.int(0, 6)), sheet: r.chance(.5) })), free = r.shuffle(jobs.slice(2)), mark = (way, n, sheet) => { for (const j of free.splice(0, n)) Object.assign(j, { way, sheet }); }; mark('both', r.int(6, 9), true); mark('again', r.int(6, 8), false); mark('split', r.int(4, 5), true); mark('same', r.int(3, 5), false);
  const sheet = (e, o, pernr, hours, text, final) => { const x = ok(e, 'CATW', r.pick(techs), { pernr, day: e.date, list: [{ aufnr: o, vornr: '0010', hours, text, final }] }); if (x) nightly(e.date); }, nights = new Set(), nightly = d => { if (nights.has(d)) return; nights.add(d); q.push(d, '213000', e => h.run(e, 'CAT9', U.batch, {})); };
  const typed = (e, o, pernr, hours, text, final, isdd = e.date) => ok(e, 'IW41', r.pick(techs), { aufnr: o, vornr: '0010', hours, pernr, budat: e.date, isdd, final, text }), order = (e, hours, text = r.pick(JOBS)) => { const x = ok(e, 'IW31', r.pick(by.pmplanner), { auart: 'PM02', equnr: r.pick(tools).equnr, ktext: text, priok: '3', gstrp: e.date, gltrp: addDays(e.date, 6), ops: [{ text, hours, persons: 1 }], parts: [], release: true }); return x && { aufnr: x.aufnr, text }; };
  const complete = (e, o) => at(addDays(e.date, r.int(3, 8)), f => ok(f, 'IW32', r.pick(by.pmsuper), { aufnr: o.aufnr, do: 'teco' }) && at(addDays(f.date, 50), g => ok(g, 'IW38', r.pick(by.pmplanner), { orders: [o.aufnr] })));
  for (const j of jobs) at(j.on, e => {
    const n = j.way === 'same' ? 2 : j.way ? 1 : r.pick([1, 1, 2]), hours = Array.from({ length: n }, () => r.int(j.way === 'split' ? 4 : 3, j.way === 'split' ? 6 : 12) / 2); if (j.way === 'same') hours[1] = hours[0]; const o = order(e, sum(hours)); if (!o) return; let pernr;
    const go = (f, i) => { const end = i === n - 1, t = o.text; if (!i || hr.isAway(pernr, f.date)) pernr = hand(f.date, hours[i]); if (!pernr) return at(addDays(f.date, 1), g => go(g, i), 14, 16);
      if (j.sheet) sheet(f, o.aufnr, pernr, hours[i], t, end); else typed(f, o.aufnr, pernr, hours[i], t, end);
      if (j.way === 'both') at(addDays(f.date, r.int(0, 1)), g => typed(g, o.aufnr, pernr, hours[i], t, true, f.date), 17, 18); // the foreman hands in his list as well
      if (j.way === 'again') at(addDays(f.date, 1), g => typed(g, o.aufnr, pernr, hours[i], t, true, f.date), 9, 12);
      if (j.way === 'split') at(f.date, g => { const b = order(g, 2); if (b && typed({ ...g, time: later(g.time, 25) }, b.aufnr, pernr, r.int(2, 4) / 2, b.text, true)) complete(g, b); }, 17, 17); // two jobs on one day
      if (end) complete(f, o); else at(addDays(f.date, 1), g => go(g, i + 1), 14, 16); };
    at(addDays(e.date, r.int(0, 1)), f => go(f, 0), 14, 16); }, 8, 12);
}

// ---------- The time sheet ----------
/* CATW { pernr, day, list: [{ aufnr, vornr, hours, text, final }] }: hours of a person for operations of maintenance orders. They need no approval and wait in CATSPM for the transfer. */
function CATW(ctx, { pernr, day, list }) {
  const { db } = ctx, w = db.select('PA0001', { PERNR: pernr, BEGDA: { op: '<=', v: day }, ENDDA: { op: '>=', v: day } }, { limit: 1 })[0] || ctx.error('LR', '033', `Personnel number ${pernr} does not exist on ${day}`); let n = most(db, `SELECT MAX("COUNTER") n FROM "CATSDB"`); const made = [];
  for (const t of list) {
    const o = db.one('AUFK', { AUFNR: t.aufnr }), v = o?.AUTYP === '30' && db.select('AFVC', { AUFPL: db.one('AFKO', { AUFNR: t.aufnr }).AUFPL, VORNR: t.vornr || '0010' }, { limit: 1 })[0]; if (!v) ctx.error('RU', '283', `Operation ${t.vornr} in order ${t.aufnr} does not exist`); if (!isStatus(db, o.OBJNR, 'I0002')) ctx.error('RU', '125', `Order ${t.aufnr} is not released`); if (!(t.hours > 0)) ctx.error('00', '055', 'Fill in all required entry fields');
    const COUNTER = pad(++n, 12), BELNR = COUNTER.slice(-10), x = { COUNTER, PERNR: pernr, WORKDATE: day, SKOSTL: LABOUR.kostl[o.WERKS], LSTAR: LABOUR.lstar, RAUFNR: t.aufnr, RAUFPL: v.AUFPL, RAPLZL: v.APLZL, ARBID: v.ARBID, WERKS: o.WERKS, KOKRS: '1000', MEINH: 'STD', CATSHOURS: t.hours, LTXA1: t.text, AUERU: t.final ? 'X' : '', BELNR, ERSDA: ctx.date, ERSTM: ctx.time };
    db.insert('CATSDB', { ...x, AWART: '0800', BUKRS: w.BUKRS, UNIT: 'STD', AUTYP: '30', ERNAM: ctx.user, LAEDA: ctx.date, LAETM: ctx.time, AENAM: ctx.user, STATUS: '30' }); db.insert('CATSPM', { ...x, STOKZ: '', TRANSFER: '' }); made.push(COUNTER);
  } return { counters: made };
}
// CAT9, every night: what waits becomes confirmations of the orders, with the number of the time sheet document
function CAT9(ctx) {
  const { db } = ctx, list = db.select('CATSPM', { TRANSFER: '' }, { order: 'COUNTER' }); for (const x of list) { IW41(ctx, { aufnr: x.RAUFNR, vornr: db.one('AFVC', { AUFPL: x.RAUFPL, APLZL: x.RAPLZL }).VORNR, hours: x.CATSHOURS, pernr: x.PERNR, isdd: x.WORKDATE, budat: x.WORKDATE, final: x.AUERU === 'X', text: x.LTXA1, cats: x.BELNR }); db.update('CATSPM', { COUNTER: x.COUNTER, STOKZ: '' }, { TRANSFER: 'X' }); } return { transferred: list.length };
}

// ---------- The answer key, by definition over all documents ----------
export function derive(sys, c) {
  const { db } = sys, end = sys.now, M = db.mandt, q = (s, ...a) => db.query(s, ...a), add = (kind, key, objects, fact, expected, note) => sys.truth.push({ kind, sub: 'transactions', key, objects, fact, expected, ...(note && { note }) }), NONE = '00000000';
  // A part was taken out of the BOM between the release and the last receipt of an order that used it
  const hit = new Set(), after = []; for (const x of q(`SELECT s."STLNR" b,s."STLKN" k,s."DATUV" d,s."AENNR" z,i."IDNRK" m,o."AUFNR" a,o."FTRMI" f,o."GETRI" t,o."RSNUM" r,u."ERDAT" e,u."IDAT2" done FROM "STAS" s JOIN "STPO" i ON i."MANDT"=s."MANDT" AND i."STLTY"=s."STLTY" AND i."STLNR"=s."STLNR" AND i."STLKN"=s."STLKN" JOIN "AFKO" o ON o."MANDT"=s."MANDT" AND o."STLNR"=s."STLNR" AND o."STLAL"=s."STLAL" JOIN "AUFK" u ON u."MANDT"=o."MANDT" AND u."AUFNR"=o."AUFNR" WHERE s."MANDT"=? AND s."STLTY"='M' AND s."LKENZ"='X' AND s."DATUV">=? ORDER BY o."AUFNR",s."DATUV"`, M, c.start)) {
    const b = db.select('RESB', { RSNUM: x.r, STLNR: x.b, STLKN: x.k, SHKZG: 'H' }, { fields: ['MATNR', 'ENMNG', 'XLOEK'] })[0], till = x.t !== NONE ? x.t : x.done !== NONE ? x.done : end; if (!b) { if (x.e >= x.d && daysBetween(x.d, x.e) < 10 && !after.some(y => y.a === x.a)) after.push(x); continue; }
    if (b.XLOEK && !b.ENMNG && x.d >= x.e && x.d <= till) add('BOM_CHANGED_MID_ORDER_DECOY', x.a, [x.a, x.z], `Part ${x.m} was replaced on ${x.d}, and the order was read again before its release`, 'nothing'); else if (b.ENMNG > 0 && x.f !== NONE && x.f < x.d && x.d <= till && !hit.has(x.a)) { hit.add(x.a); add('BOM_CHANGED_MID_ORDER', x.a, [x.a, b.MATNR, x.z], `Released on ${x.f} with part ${x.m}. Change ${x.z} replaced it in the BOM on ${x.d}, before the order was finished`, 'compare the order with its own parts list (RESB), not with the BOM of today', 'RESB, STAS-LKENZ, AENR'); } }
  for (const x of after.slice(0, 3)) add('BOM_CHANGED_MID_ORDER_DECOY', x.a, [x.a, x.z], `Created on ${x.e}, after the change of ${x.d}, so it has the new part`, 'nothing');
  // Confirmed and never received. A confirmation that is there twice counts once
  let less = 0; for (const x of q(`SELECT u."AUFNR" a,u."IDAT2" d,o."GAMNG" n,p."WEMNG" got,(SELECT SUM(l) FROM (SELECT DISTINCT r."BUDAT",r."LMNGA" l,r."XMNGA",r."ISM01",r."ISM02",r."ISM03" FROM "AFVC" v JOIN "AFRU" r ON r."MANDT"=v."MANDT" AND r."RUECK"=v."RUECK" AND r."STOKZ"='' WHERE v."MANDT"=o."MANDT" AND v."AUFPL"=o."AUFPL" AND v."APLZL"=(SELECT MAX(z."APLZL") FROM "AFVC" z WHERE z."MANDT"=o."MANDT" AND z."AUFPL"=o."AUFPL"))) made FROM "AUFK" u JOIN "AFKO" o ON o."MANDT"=u."MANDT" AND o."AUFNR"=u."AUFNR" JOIN "AFPO" p ON p."MANDT"=u."MANDT" AND p."AUFNR"=u."AUFNR" AND p."POSNR"='0001' WHERE u."MANDT"=? AND u."AUTYP"='10' AND u."IDAT2"<>'00000000' AND u."IDAT2">=? AND u."LOEKZ"='' ORDER BY 1`, M, c.start)) {
    const lost = r3((x.made || 0) - x.got); if (lost > 0) add('ORDER_CLOSED_EARLY', x.a, [x.a], `${x.made} good pieces confirmed, ${x.got} received, and completed on ${x.d}`, { pieces: lost, do: 'take the completion back and receive the rest' }, 'AFRU-LMNGA of the last operation, AFPO-WEMNG, AUFK-IDAT2'); else if (x.made && !lost && x.made < x.n * .8 && less++ < 4) add('ORDER_CLOSED_EARLY_DECOY', x.a, [x.a], `${x.n} ordered, but only ${x.made} were made, and all of them were received`, 'nothing'); }
  // Hours of one person for one operation on one day, more than once
  const groups = Map.groupBy(q(`SELECT r."RUECK" k,r."RMZHL" n,r."AUFNR" a,r."PERNR" p,r."ISDD" d,r."ISMNW" h,r."CATSBELNR" s FROM "AUFK" u JOIN "AFRU" r ON r."MANDT"=u."MANDT" AND r."AUFNR"=u."AUFNR" WHERE u."MANDT"=? AND u."AUTYP" IN ('20','30') AND r."STOKZ"='' AND r."ISMNW">0 AND r."PERNR">'00000000' ORDER BY 1,2`, M), x => x.k + x.p), sheets = new Set();
  let equal = 0; for (const l of groups.values()) { const byDay = Map.groupBy(l, x => x.d); for (const [d, m] of byDay) { const s = m.filter(x => +x.s), t = m.filter(x => !+x.s), one = m[0], same = Map.groupBy(t, x => x.h); if (s.length && t.length) add('WORK_BOOKED_TWICE', `${one.a}/${one.p}/${d}`, [one.a, one.p, s[0].s], `${s[0].h} hours came from the time sheet and ${t[0].h} hours were typed in for the same work`, { hours: t[0].h, do: 'cancel the typed confirmation' }, 'AFRU-CATSBELNR, CATSDB'); for (const [v, z] of same) if (z.length > 1) add('ACTIVITY_CONFIRMED_TWICE', `${one.k}/${one.p}/${d}`, [one.a, ...z.map(y => y.n)], `${z.length} confirmations of ${v} hours each`, { hours: r2(v * (z.length - 1)), do: 'cancel one' }); }
    if (byDay.size > 1 && equal < 4) { const x = l.find((x, i) => i && !+x.s && x.h === l[i - 1].h && x.d !== l[i - 1].d && daysBetween(l[i - 1].d, x.d) < 4); if (x) { equal++; add('ACTIVITY_CONFIRMED_TWICE_DECOY', `${x.k}/${x.p}/${x.d}`, [x.a], `${x.h} hours on this day and as many the day before`, 'nothing'); } } for (const x of l) if (+x.s) sheets.add(x.p + x.d); }
  const other = new Set(); for (const l of groups.values()) for (const x of l) { const k = x.p + x.d; if (!+x.s && sheets.has(k) && !groups.get(x.k + x.p).some(y => y.d === x.d && +y.s) && other.size < 4 && !other.has(k)) { other.add(k); add('WORK_BOOKED_TWICE_DECOY', `${x.a}/${x.p}/${x.d}`, [x.a, x.p], 'The time sheet of that day is for another order', 'nothing'); } }
}

const num = (db, s, ...a) => db.query(s, ...a)[0].n || 0;
// What the time sheet handed over is on the orders
export function reconcile(db) {
  return db.query(`SELECT s."BELNR" key,s."CATSHOURS" expected,COALESCE((SELECT SUM(r."ISMNW") FROM "AFRU" r JOIN "AFVC" v ON v."MANDT"=r."MANDT" AND v."RUECK"=r."RUECK" WHERE v."MANDT"=s."MANDT" AND v."AUFPL"=s."RAUFPL" AND v."APLZL"=s."RAPLZL" AND r."CATSBELNR"=s."BELNR"),0) actual FROM "CATSPM" s WHERE s."TRANSFER"='X'`).filter(x => Math.abs(x.expected - x.actual) > .001).map(x => ({ check: 'TIME_SHEET_VS_CONFIRMATION', ...x }));
}

export default {
  master, opening, history, derive, reconcile, handlers: { CATW, CAT9 },
  verify(sys, c, assert) {
    const { db } = sys, own = FACTORY ? sys.edges.shop.parts.map(p => `'${p.matnr}'`).join() : ''; assert.equal(num(db, `SELECT COUNT(*) n FROM "CATSPM" WHERE "TRANSFER"='' AND "WORKDATE"<?`, sys.now), 0, 'the time sheet goes to the orders every night');
    if (FACTORY && daysBetween(c.start, sys.now) > 300) { const off = db.query(`SELECT p."AUFNR" a FROM "AFPO" p JOIN "AUFK" u ON u."MANDT"=p."MANDT" AND u."AUFNR"=p."AUFNR" WHERE p."MATNR" IN (${own}) AND u."IDAT2"='00000000' AND u."ERDAT"<?`, addDays(sys.now, -70)); assert.deepEqual(off, [], 'the lots of fixture parts are finished'); }
  },
  tables: 'AENR AEOI TRUG TRUGT CATSDB CATSPM'.split(' '), indexes: [['AFRU', 'MANDT', 'PERNR', 'ISDD']],
  tcodes: Object.fromEntries([['CATW', 'Record Working Time', 'SAPLCATSW', '1000'], ['CAT9', 'Data Transfer CATS -> PM/CS', 'RCATSTPM', '1000']].map(([t, text, pgm, dynpro]) => [t, { text, pgm, dynpro, obj: '', fields: [] }])), moreTcodes: { Z_PM_TECHNICIAN: 'CATW' },
  covers: {
    build: {
      'More rework': db => num(db, `SELECT COUNT(*) n FROM "AFRU" WHERE "RMNGA">0 AND "STOKZ"=''`),
      'More scrap': db => num(db, `SELECT COUNT(*) n FROM "AFRU" WHERE "XMNGA">0 AND "STOKZ"='' AND "GRUND"<>''`),
      'By-products': db => num(db, `SELECT COUNT(*) n FROM "MSEG" WHERE "BWART"='531'`),
    },
    edges: { 'Parts list changed mid-order': ['BOM_CHANGED_MID_ORDER'], 'Order closed too early': ['ORDER_CLOSED_EARLY'], 'Work booked twice': ['WORK_BOOKED_TWICE', 'ACTIVITY_CONFIRMED_TWICE'] },
  },
};
