// Materials of the sixteen new plants, about 8,700: each factory has its own product line with parts lists on up to four levels, routings on its own work centres, production versions and a cost estimate that gives the standard price.
// Distribution centres and service plants have trading spares and get products from the factories. Everything is planned in memory first, so the numbers rise with the day of creation; then it is written level by level.
import { addDays, daysBetween, fiscal, pad, r2, r3, sum } from '../../core/util.js';
import { Ctx } from '../../core/system.js';
import { creator } from '../sales/late.js';
import { put } from '../kit.js';
import { CHARACTERISTICS } from '../logistics/customizing.js';
import { estimate, saveEstimate, setPrice, takeOver } from '../production/costing.js';
import { forget } from '../production/structure.js';
import { TARGET } from './plan.js';
import { LINES, linesOf, MAKE, spare } from './lines.js';
import { created, block, split } from './write.js';

const FACTOR = { factory: 1.27, dc: 0.62, service: 0.55 }, SALES = 29e6, OPEN = 99999999, NOW = '99991231', COST_DAY = '20240401', E = { SPRAS: 'E' };
// Material type: valuation class, first number, buyer group, planner, storage location
const TYPE = { ROH: ['3000', 11000000, '001', '002', 'raw'], ERSA: ['3040', 21000000, '002', '003', 'spare'], VERP: ['3050', 31000000, '003', '003', 'raw'], FERT: ['7920', 71000000, '', '001', 'fin'], HALB: ['7900', 71000000, '', '004', 'raw'], HAWA: ['3100', 71000000, '002', '003', 'fin'] };
// What a factory with 630 materials keeps besides the parts of its own products: [material group, type, how many]
const COMMON = [['01001', 'ROH', 24], ['01002', 'ROH', 18], ['01004', 'ROH', 6], ['01005', 'ROH', 26], ['01006', 'ROH', 7], ['02001', 'ROH', 22], ['02002', 'ROH', 14], ['02003', 'ROH', 10], ['02001', 'ERSA', 14], ['02002', 'ERSA', 24], ['02003', 'ERSA', 18], ['02004', 'ERSA', 40], ['02005', 'ERSA', 32], ['02006', 'ERSA', 9], ['03001', 'VERP', 14], ['03002', 'VERP', 8], ['03003', 'VERP', 10]];
const KEEP = [['02001', 'ERSA', 5], ['02002', 'ERSA', 8], ['02003', 'ERSA', 6], ['02005', 'ERSA', 9], ['02006', 'ERSA', 4], ['03001', 'VERP', 9], ['03002', 'VERP', 5], ['03003', 'VERP', 6]];
// Kinds of work: [work centre begins with, or this one instead, cost of a minute with overhead, machine minutes for a minute of labour]
const WORK = { saw: [/^SAW/, /^CUT/, 10.8, 0.9], laser: [/^CUT/, /^SAW/, 10.8, 1.1], lathe: [/^CNC/, /^VMC/, 10.8, 1.05], mill: [/^VMC/, /^CNC/, 10.8, 1.1], drill: [/^DRL/, /^VMC/, 10.8, 0.9], grind: [/^GRD/, /^DRL/, 10.8, 0.95], weld: [/^WLD/, /^ASM01/, 7, 0.4], pre: [/^ASM01/, /^ASM/, 6.7, 0.15], main: [/^ASM0[23]/, /^ASM/, 6.7, 0.1], test: [/^TST/, /^PCK/, 8.9, 0.6], paint: [/^PNT/, /^TST/, 8.9, 0.5], pack: [/^PCK/, /^PNT/, 8.6, 0.1] };
const HSN = { 2710: 'Lubricating and hydraulic oils', 3208: 'Paints and varnishes', 3403: 'Lubricating preparations', 3920: 'Plates and film of plastics', 3926: 'Other articles of plastics', 4010: 'Transmission belts of rubber', 4016: 'Articles of vulcanised rubber', 4415: 'Packing cases and pallets of wood', 4819: 'Cartons and boxes of paper or board', 6815: 'Articles of stone or carbon', 7208: 'Flat-rolled products of iron or steel', 7214: 'Bars and rods of iron or steel', 7219: 'Flat-rolled products of stainless steel', 7222: 'Bars of stainless steel', 7307: 'Tube or pipe fittings', 7318: 'Screws, bolts, nuts and washers', 7325: 'Cast articles of iron or steel', 7326: 'Other articles of iron or steel', 7407: 'Copper bars and rods', 7604: 'Aluminium bars and profiles', 7605: 'Aluminium wire', 7606: 'Aluminium plates and sheets', 8207: 'Interchangeable tools', 8402: 'Steam boilers', 840290: 'Parts of boilers', 8412: 'Other engines and motors', 841290: 'Parts of engines and motors', 8413: 'Pumps for liquids', 841391: 'Parts of pumps', 8414: 'Air or vacuum pumps, compressors, fans', 841490: 'Parts of compressors and fans', 8421: 'Filtering machinery', 842199: 'Parts of filters', 8425: 'Pulley tackle and hoists', 843110: 'Parts of hoists', 8479: 'Machines with individual functions', 847990: 'Parts of such machines', 8481: 'Taps, cocks and valves', 848190: 'Parts of valves', 8482: 'Ball or roller bearings', 8483: 'Transmission shafts, gears, couplings', 848390: 'Parts of gears and couplings', 8484: 'Gaskets and mechanical seals', 8501: 'Electric motors and generators', 8503: 'Parts of electric motors', 8532: 'Electrical capacitors', 8536: 'Switches, relays, connectors', 8537: 'Boards and panels for control', 8544: 'Insulated wire and cable', 9025: 'Thermometers', 9026: 'Instruments for flow and pressure' };

// Quality: characteristics on the routing [text, unit, target from, to, tolerance]; without numbers it is a look with good or bad
const FINAL = [['Mounting height', 'MM', 80, 420, 0.5], ['Shaft run-out', 'MM', 0.05, 0.05, 0.03], ['Paint thickness, micron', '', 80, 80, 20], ['Noise level, dB', '', 68, 78, 4], ['Name plate and marking'], ['Visual check']], MACHINED = [['Bore diameter', 'MM', 25, 160, 0.05], ['Shaft seat', 'MM', 20, 110, 0.05], ['Overall length', 'MM', 60, 480, 0.3], ['Flatness', 'MM', 0.05, 0.05, 0.04], ['Roughness', 'MM', 0.8, 1.6, 0.3], ['Visual check']];
const ARRIVAL = { '01001': ['HARDNESS', 'DIAMETER', 'TENSILE'], '01003': ['HARDNESS', 'DIAMETER'], '01005': ['SHOREA', 'DIAMETER'] };
// Products are inspected after the goods receipt from the order (04), machined parts during production (03), some raw materials on arrival (01)
function inspections(sys, c, all) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/05/quality'), eve = addDays(c.start, -1); let nr = Math.max(1000, +db.query(`SELECT MAX("PLNNR") n FROM "PLKO" WHERE "PLNTY"='Q'`)[0].n || 0);
  for (const x of all) if (x.plnnr && x.level !== undefined && !x.dead && !x.noTime) {
    const final = x.type === 'FERT'; if (!r.chance(final ? 0.6 : x.level === 2 ? 0.3 : 0)) continue; const w = x.home.werks, on = x.from > eve ? eve : x.from, by = creator(c, r, on, 'quality'), at = x.ops.findIndex(o => o[0] === 'test');
    db.insert('QMAT', { ART: final ? '04' : '03', MATNR: x.matnr, WERKS: w, PPL: 'X', ...(final && { INSMK: 'X', MPDAU: 1 }), AKTIV: 'X', APP: 'X' }); if (final) db.update('MARC', { MATNR: x.matnr, WERKS: w }, { INSMK: 'X' });
    const list = final ? FINAL : MACHINED, seen = [...r.shuffle(list.slice(0, -1)).slice(0, r.int(2, 3)), list.at(-1)];
    seen.forEach(([text, unit, lo, hi, tol], i) => { const goal = lo === undefined ? 0 : lo === hi || hi < 5 ? r.pick([lo, hi]) : r.int(lo, hi); db.insert('PLMK', { PLNTY: 'N', PLNNR: x.plnnr, PLNKN: at < 0 ? x.ops.length : at + 1, KZEINSTELL: '', MERKNR: (i + 1) * 10, ZAEHL: 1, GUELTIGAB: on, ERSTELLER: by, ERSTELLDAT: on, KURZTEXT: text, MASSEINHSW: unit || '', STELLEN: 2, ...(goal ? { SOLLWERT: goal, TOLERANZOB: r3(goal + tol), TOLERANZUN: r3(goal - tol), KATALGART1: '' } : { KATALGART1: '1', KATAB1: 'X' }), PRUEFEINH: 1 }); });
  }
  for (const p of G.plants) if (p.kind === 'factory') for (const x of r.shuffle(all.filter(x => ARRIVAL[x.matkl] && x.type === 'ROH' && !x.idle && x.from < eve && x.werks.includes(p.werks) && x.need?.[p.werks] > 0)).slice(0, r.int(6, 10))) {
    const W = { MATNR: x.matnr, WERKS: p.werks }, key = { PLNTY: 'Q', PLNNR: pad(++nr, 8) }, on = addDays(x.from, r.int(0, daysBetween(x.from, eve))), by = creator(c, r, on, 'quality'), D = { DATUV: on, ANDAT: on, ANNAM: by };
    db.update('MARC', W, { QMATV: 'X' }); db.insert('QMAT', { ART: '01', ...W, PPL: 'X', MER: 'X', INSMK: 'X', APA: 'X', AKTIV: 'X', MPDAU: r.int(1, 3) });
    db.insert('PLKO', { ...key, PLNAL: '01', ZAEHL: 1, ...D, VERWE: '5', WERKS: p.werks, STATU: '4', PLNME: x.meins, LOSBS: OPEN, KTEXT: 'Incoming ' + x.txt.slice(0, 31) }); db.insert('MAPL', { ...W, ...key, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, ...D });
    db.insert('PLPO', { ...key, PLNKN: 1, ZAEHL: 1, ...D, VORNR: '0010', STEUS: 'QM01', WERKS: p.werks, LTXA1: 'Check on arrival', MEINH: x.meins, UMREN: 1, UMREZ: 1, BMSCH: 1 });
    ARRIVAL[x.matkl].forEach((k, i) => { const [, text, unit, lo, hi] = CHARACTERISTICS.find(z => z[0] === k); db.insert('PLMK', { ...key, PLNKN: 1, KZEINSTELL: '', MERKNR: (i + 1) * 10, ZAEHL: 1, GUELTIGAB: on, ERSTELLER: by, ERSTELLDAT: on, QPMK_REF: '', QPMK_ZAEHL: '1010', VERWMERKM: k, MKVERSION: '000001', KURZTEXT: text, STELLEN: 2, MASSEINHSW: unit, TOLERANZOB: hi, TOLOBNI: 'X', TOLERANZUN: lo, TOLUNNI: 'X' }); });
  }
}

function customizing(sys, c) {
  const G = sys.group, lines = linesOf(sys.rng, c.product); for (const p of G.plants) if (p.kind === 'factory') p.line = lines[p.nr - 1];
  put(sys, 'T023', { MATKL: '01006' }); put(sys, 'T023T', { ...E, MATKL: '01006', WGBEZ: 'Paints and resins', WGBEZ60: 'Paints, varnishes and resins' });
  // A plant that gets products from several factories has one special procurement key for each of them
  const from = G.plants.filter(p => p.kind === 'factory'); for (const p of G.plants) if (p.kind !== 'factory') put(sys, 'T024D', { WERKS: p.werks, DISPO: '003', DSNAM: p.kind === 'dc' ? 'Trading goods' : 'Spare parts', DSTEL: String(4203 + p.nr * 20), EKGRP: '002', PRCTR: p.prctr }); for (const p of G.plants) if (p.kind !== 'factory') for (const f of from) { const k = 'P' + 'ABCDEFGHIJKLMNOP'[f.nr - 1]; put(sys, 'T460A', { WERKS: p.werks, SOBSL: k, BESKZ: 'F', SOBES: '7', WRK02: f.werks }); put(sys, 'T460T', { ...E, WERKS: p.werks, SOBSL: k, LTEXT: `Stock transfer (proc.from plant ${f.werks})` }); }
}

// ---------- The plan ----------
function plan(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/05/plan'), all = [], texts = new Set(db.select('MAKT', { SPRAS: 'E' }, { fields: ['MAKTX'] }).map(x => x.MAKTX)), late = '20240315', before = addDays(c.start, -45);
  const unique = t => { t = t.slice(0, 40).trim(); let u = t, n = 1; while (texts.has(u)) u = `${t.slice(0, 36).trim()} ${++n}`; texts.add(u); return u; }, add = x => { all.push(x); return x; }, clip = (d, hi = before) => d < '20140402' ? '20140402' : d > hi ? hi : d;
  const old = p => clip(addDays(p.since, r.int(-140, 40)), late), some = p => clip(addDays(p.since, Math.floor(r.next() ** 1.2 * Math.max(60, daysBetween(p.since, late)))), late);
  const bought = (type, matkl, p, make = MAKE[matkl]) => { for (let i = 0; ; i++) { const m = make(r); if (m[0].length > 40 || texts.has(m[0]) && i < 300) continue; const [txt, meins, price, kg, hsn, lot] = m; return add({ type, matkl, txt: unique(txt), meins, price, kg, hsn, lot, werks: [p.werks], from: old(p), home: p }); } };
  const n = split(TARGET.materials, G.plants, FACTOR), byGroup = new Map(), dcs = G.plants.filter(p => p.kind === 'dc'), shops = G.plants.filter(p => p.kind === 'service'), products = [];
  // Bars, screws, bearings: a quarter of them is known in another plant already
  const commons = (p, list, f) => Object.groupBy(list.flatMap(([matkl, type, many]) => Array.from({ length: Math.max(2, Math.round(many * f)) }, () => { const k = matkl + type, there = byGroup.get(k) || [], x = there.length > 12 && r.chance(0.25) ? r.pick(there) : null; if (x && !x.werks.includes(p.werks)) { x.werks.push(p.werks); return x; } const y = bought(type, matkl, p); (byGroup.get(k) || byGroup.set(k, []).get(k)).push(y); return y; })), x => x.matkl + x.type);

  for (const p of G.plants.filter(p => p.kind === 'factory')) {
    const L = LINES[p.line], many = n.get(p.werks), start = all.length, C = commons(p, COMMON.map(x => x[1] !== 'ROH' || !{ '02001': 'b', '02002': 'e', '02003': 'h', '01004': 'w' }[x[0]] ? x : x[0] === '01004' ? ['01004', 'ROH', L.wire ? 16 : 0] : L.use.includes({ '02001': 'b', '02002': 'e', '02003': 'h' }[x[0]]) ? x : [x[0], 'ROH', 0]).filter(x => x[2]), many / 630);
    const turns = new Map(), turn = k => { const l = C[k], t = turns.get(k) ?? r.int(0, l.length - 1); turns.set(k, t + 1); return l[t % l.length]; };
    // A part whose price suits the machine: one of the four nearest to what it may cost
    const fit = (k, inr) => { const l = C[k].toSorted((a, b) => Math.abs(Math.log(a.price / inr)) - Math.abs(Math.log(b.price / inr))); return l[Math.min(l.length - 1, r.int(0, 3))]; }, has = u => L.use.includes(u);
    // The sizes: from the window of the catalogue where a middle machine costs less than about 100,000
    const kg = i => L.kg[0] * (L.kg[1] / L.kg[0]) ** (i / 13), wide = Math.min(9, Math.max(5, Math.round(many / 80))), max = L.sizes.findLastIndex((_, i) => kg(i) * L.inr < 170000), lo = Math.max(0, Math.min(r.int(0, 3), max - wide + 1)), sizes = Array.from({ length: Math.min(wide, 14 - lo) }, (_, i) => lo + i), series = r.shuffle(L.series), done = new Map(), own = (k, f) => { if (!done.has(k)) done.set(k, f()); return done.get(k); };
    const models = series.flatMap((s, j) => sizes.map(i => ({ s, i, j }))).sort((a, b) => a.j + a.i / 3 - b.j - b.i / 3 || a.i - b.i);
    const item = (x, menge, more) => ({ x, menge, ...more }), half = (level, txt, items, budget, ops, W, from, more) => add({ type: 'HALB', matkl: '07002', txt: unique(txt), meins: 'EA', kg: Math.max(0.05, r3(W)), hsn: L.part, werks: [p.werks], home: p, level, items: merge(items), budget, ops, from, ...more });
    const merge = l => { const m = new Map(); for (const i of l) if (i && i.menge > 0) { const y = m.get(i.x); if (y) y.menge = r3(y.menge + i.menge); else m.set(i.x, i); } return [...m.values()]; };
    const casting = (txt, w, from, rate) => add({ type: 'ROH', matkl: '01003', txt: unique(txt), meins: 'EA', price: r2(Math.max(18, w * rate)), kg: Math.max(0.03, r3(w)), hsn: '7325', lot: 25, werks: [p.werks], home: p, from });
    const product = ({ s: [code, words], i, j }, dead) => {
      const size = L.sizes[i], W = kg(i) * (0.92 + j * 0.05), T = W * L.inr + 700, day = dead ? clip(addDays(p.since, r.int(0, 200)), late) : some(p), no = `${code}-${(i + 1) * 10}`, pair = Math.floor(j / 2), frame = `${series[pair * 2][0]}${series[pair * 2 + 1] ? '/' + series[pair * 2 + 1][0] : ''}-${(i + 1) * 10}`, big = W > 160, rate = r.int(92, 128), near = d => clip(addDays(d, r.int(-25, 6)), late);
      const machined = ([name, share, how], label, from) => { const flat = how === 'laser', raw = flat ? fit('01002ROH', r.pick([66, 72, 80, 100, 250])) : casting(`${name} ${label} casting`, W * share * 1.08, near(from), rate); return half(2, `${name} ${label}`, [item(raw, flat ? r2(Math.max(0.05, W * share * 1.12)) : 1, { ausch: r.pick(flat ? [4, 6, 8] : [0, 0, 1, 2]) })], T * 0.02, how === 'laser' ? [['laser', 'Cut contour', 20, 0.5], ['drill', 'Drill and tap', 15, 0.3], ['grind', 'Deburr', 5, 0.2]] : how === 'drill' ? [['drill', 'Drill and tap', 25, 0.7], ['grind', 'Deburr', 5, 0.3]] : how === 'grind' ? [['mill', 'Mill faces', 25, 0.4], ['grind', 'Grind flat', 20, 0.6]] : how === 'mill' ? [['mill', 'Mill faces and bore', 45, 0.6], ['drill', 'Drill and tap', 20, 0.25], ['grind', 'Deburr and wash', 5, 0.15]] : [['lathe', 'Turn complete', 35, 0.7], ['drill', 'Drill hole circle', 15, 0.2], ['grind', 'Deburr and wash', 5, 0.1]], W * share, from, { drawing: name }); };
      const drive = own('drive' + frame, () => { // bearings, shaft and housing are the same in two series of a size
        const blank = half(3, `${L.shaft} blank ${frame}`, [item(fit('01001ROH', r.pick([75, 95, 120, 120, 150])), r2(Math.max(0.05, W * 0.07)), { ausch: r.pick([2, 3, 4]) })], T * 0.006, [['saw', 'Saw to length', 10, 1]], W * 0.065, near(day)), shaft = half(2, `${L.shaft} ${frame}`, [item(blank, 1)], T * 0.022, [['lathe', 'Turn both sides', 40, 0.55], ['mill', 'Mill keyway', 20, 0.2], ['grind', 'Grind seats', 25, 0.25]], W * 0.055, near(day), { drawing: L.shaft }), parts = L.b.map(b => machined(b, frame, near(day)));
        return half(1, `${L.units[1]} ${frame}`, [item(shaft, 1), ...parts.map(x => item(x, 1)), ...(has('b') ? [item(fit('02001ROH', T * 0.03), 1), item(fit('02001ROH', T * 0.022), 1)] : []), item(fit('01005ROH', T * 0.004), 2), item(turn('02005ERSA'), r.pick([4, 6, 8]), { bulk: true })], T * 0.028, [['pre', 'Press bearings, assemble', 15, 0.75], ['test', 'Check run-out', 10, 0.25]], W * 0.24, near(day)); });
      const plate = own('plate' + i, () => half(2, `${L.plate} ${L.name.toLowerCase()} ${(i + 1) * 10}`, [item(fit('01002ROH', r.pick([66, 72, 80, 100])), r2(Math.max(0.1, W * 0.1)), { ausch: r.pick([4, 6, 8]) })], T * 0.012, L.plate === 'Base plate' ? [['laser', 'Cut plate', 15, 0.4], ['weld', 'Weld feet', 15, 0.6]] : [['laser', 'Cut plate', 15, 0.6], ['drill', 'Drill holes', 15, 0.4]], W * 0.09, near(day))), guard = own('guard' + i, () => half(3, `Guard ${L.name.toLowerCase()} ${(i + 1) * 10}`, [item(fit('01002ROH', r.pick([70, 80, 90])), r2(Math.max(0.05, W * 0.02)), { ausch: r.pick([5, 8, 10]) })], T * 0.005, [['laser', 'Cut and bend', 10, 1]], W * 0.018, near(day)));
      const box = own('box' + i, () => big ? turn('03002VERP') : bought('VERP', '03001', p)), wet = half(1, `${L.units[0]} ${no}`, [...L.a.map(a => item(machined(a, no, near(day)), 1)), item(fit('01005ROH', T * 0.006), r.pick([1, 2, 2])), item(fit('01005ROH', T * 0.004), 1), ...(L.wire ? [item(turn('01004ROH'), r2(Math.max(0.2, W * 0.075)), { ausch: 2 })] : []), item(turn('02005ERSA'), r.pick([6, 8, 12]), { bulk: true })], T * (L.wire ? 0.05 : 0.03), L.wire ? [['pre', 'Wind and insert coils', 30, 0.6], ['paint', 'Impregnate and bake', 20, 0.25], ['test', 'Surge test', 10, 0.15]] : [['pre', 'Assemble and torque', 15, 0.8], ['test', 'Leak check', 10, 0.2]], W * sum(L.a, a => a[1]), near(day));
      const [seal, drv] = L.extra.map(([nm, matkl, hsn, share], k) => bought('ROH', matkl, p, () => [`${nm} ${k ? size + ' ' : ''}${no}`, 'EA', r2(Math.max(9, T * share * r.int(85, 115) / 100)), r3(Math.max(0.02, W * share * 0.5)), hsn, 10])), better = !dead && r.chance(0.55) ? bought('ROH', L.extra[0][1], p, () => [`${L.extra[0][0]} ${no} ${r.pick(['special', 'high temp', 'SS', 'export'])}`, 'EA', r2(Math.max(14, T * L.extra[0][3] * r.int(150, 210) / 100)), r3(Math.max(0.02, W * L.extra[0][3] * 0.5)), L.extra[0][2], 10]) : null; for (const x of [seal, drv, better]) if (x) x.from = near(day);
      const unit = half(1, `${L.units[2]} ${no}`, [item(drv, 1), item(plate, 1), ...(has('e') ? [item(fit('02002ROH', T * 0.03), r.pick([1, 1, 2]))] : []), ...(has('h') ? [item(fit('02003ROH', T * 0.03), r.pick([1, 1, 2, 4]))] : [item(fit('01005ROH', T * 0.01), 1)]), item(turn('02005ERSA'), r.pick([4, 8, 12]), { bulk: true })], T * 0.025, [['weld', 'Join and align', 20, 0.4], ['pre', 'Wire and mount', 15, 0.6]], W * 0.3, near(day));
      const last = [['main', 'Final assembly', 20, 0.5], ['test', L.test, 20, 0.22], ['paint', 'Paint and dry', 25, 0.18], ['pack', 'Pack and label', 5, 0.1]], more = [item(guard, 1), item(turn('01006ROH'), r2(Math.max(0.05, Math.min(6, W * 0.006)))), item(box, 1), item(turn('03003VERP'), r2(Math.max(0.01, Math.min(0.4, W * 0.0006)))), item(turn('02005ERSA'), r.pick([4, 8]), { bulk: true })];
      const finish = (sealed, tail, f) => { const x = add({ type: 'FERT', matkl: '07001', txt: unique(`${L.name} ${no} ${size}${tail}`), meins: 'EA', kg: r2(W * f), hsn: L.hsn, werks: [p.werks], home: p, level: 0, items: merge([item(wet, 1), item(drive, 1), item(unit, 1), item(sealed, 1), ...more.map(i => ({ ...i }))]), budget: T * 0.045 * f, ops: last, from: day, T: T * f, line: p.line, series: code, words, size }); if (!dead) products.push(x); else x.dead = true; return x; };
      const one = finish(seal, '', 1); if (better) finish(better, r.pick([' H', ' S', ' X', ' M']), 1.06); return one;
    };
    let k = 0; while (all.length - start < many - 34 && k < models.length) product(models[k++], false);
    // Products from the early years that nobody sells any more: parts list closed, a part that is blocked today, a routing where nobody typed the times
    const gone = models.slice(k, k + 3).length ? models.slice(k, k + (many > 500 ? 3 : 2)) : []; gone.forEach((m, i) => { const x = product(m, true); if (i === 0) { x.closed = true; if (r.chance(0.35)) x.flagged = true; } else if (i === 1) { const part = x.items.find(y => y.x.type === 'ROH' && y.x.werks.length === 1 && y.x.matkl !== '01006') || x.items.find(y => y.x.type === 'ROH'); part.x.status = r.pick(['01', '02']); part.x.gone = true; } else x.noTime = true; });
    // One price in three factories was typed in by hand and never looked at again
    if (p.nr % 4 === 2) { const l = all.slice(start).filter(x => x.type === 'HALB' && x.level === 2 && !x.items.some(i => i.x.gone)); if (l.length) r.pick(l.slice(0, 40)).typed = r.pick([0.6, 1.45, 1.7]); }
    // What no machine has asked for yet takes the place of a part with nearly the same price
    const rows = r.shuffle(all.slice(start).filter(x => x.items && !x.dead)).flatMap(x => x.items.map(i => [x, i])), taken = new Map(); for (const [, i] of rows) taken.set(i.x, (taken.get(i.x) || 0) + 1);
    for (const k of Object.keys(C)) if (/ROH$|02005ERSA|VERP$/.test(k)) for (const u of C[k].slice(Math.floor(C[k].length / 14))) if (!taken.get(u)) { const at = rows.find(([x, i]) => i.x.matkl === u.matkl && i.x.type === u.type && taken.get(i.x) > 1 && u.price < i.x.price * 1.7 && u.price > i.x.price / 1.7 && !x.items.some(y => y.x === u)); if (at) { taken.set(at[1].x, taken.get(at[1].x) - 1); taken.set(u, 1); at[1].x = u; } }
  }
  // Trading spares, and what every depot keeps for itself
  for (const p of [...dcs, ...shops]) {
    const many = n.get(p.werks), start = all.length; commons(p, KEEP, Math.min(1.6, many / 280)); const there = all.filter(x => x.type === 'HAWA');
    for (const x of r.shuffle(there).slice(0, Math.round(many * 0.4))) x.werks.push(p.werks); while (all.length - start < many) { const x = bought('HAWA', '08001', p, spare); x.from = some(p); }
  }
  // Which products lie in which depot: near ones first, then what sells well
  for (const x of products) { const to = [...r.shuffle(dcs).slice(0, r.weighted([[0, 3], [1, 5], [2, 2.5], [3, 1]])), ...(r.chance(0.16) && shops.length ? [r.pick(shops)] : [])]; for (const p of to) x.werks.push(p.werks); x.depots = to.map(p => p.werks); }

  // ---------- slips, forgotten and new records
  const loose = all.filter(x => ['ROH', 'ERSA', 'VERP', 'HAWA'].includes(x.type)), used = new Set(all.flatMap(x => (x.items || []).map(i => i.x)));
  for (const x of r.shuffle(loose.filter(x => x.meins === 'EA' && x.kg < 60)).slice(0, Math.round(all.length * 0.005))) { const how = r.weighted([['none', 4], ['dimension', 3], ['tonne', 2]]); x.gewei = how === 'none' ? '' : how === 'dimension' ? r.pick(['L', 'M', 'EA']) : 'TO'; if (how === 'tonne' && x.kg < 0.5) x.kg = r.int(5, 90) / 10; x.bad = how === 'none' ? 'has a weight but no weight unit' : how === 'dimension' ? `has the weight unit ${x.gewei}, which is not a unit of mass` : `would weigh ${x.kg} tonnes a piece`; }
  const free = r.shuffle(loose.filter(x => !used.has(x) && !x.bad)); let i = 0;
  for (; i < all.length * 0.02; i++) if (free[i]) { free[i].idle = true; if (r.chance(0.2)) free[i].flagged = true; } // never bought, never used
  for (let k = 0; k < all.length * 0.006; k++, i++) { const x = free[i]; if (!x) break; add({ ...x, werks: [r.pick(x.werks)], from: clip(addDays(x.from, r.int(120, 1400))), txt: unique(r.chance(0.5) ? x.txt.toUpperCase() : x.txt.replace(/ mm\b/, 'mm').replace(/ x /g, 'x').replace(/^(\S+) (\S+)/, '$2 $1')), idle: true }); } // the same thing with a second number, because the first one was not found
  for (let k = 0; k < all.length * 0.012; k++, i++) { const x = free[i]; if (x) x.from = addDays(c.start, r.int(20, daysBetween(c.start, c.end) - 200)); }
  for (const x of r.shuffle(all.filter(x => x.type === 'HAWA' && !x.idle && !x.bad)).slice(0, Math.max(1, Math.round(all.length * 0.0015)))) x.hsn = '';
  // A part is not older than what it is made of
  const level = x => { if (!x.items) return x.from; if (!x.sorted) { x.sorted = true; for (const y of x.items) { const d = level(y.x); if (d > x.from) x.from = d; } } return x.from; }; for (const x of all) level(x);

  // ---------- How many pieces a month: sales of the plant, then down the parts lists
  G.goods = [];
  for (const p of G.plants) {
    const list = all.filter(x => !x.dead && !x.idle && x.werks.includes(p.werks) && (x.type === 'FERT' || x.type === 'HAWA')); if (!list.length) continue; const price = x => x.type === 'FERT' ? x.T * 1.45 : x.price * 1.7, own = list.filter(x => x.type === 'FERT'), other = list.filter(x => x.type === 'HAWA'), w = new Map(list.map(x => [x, (0.12 + r.next() ** 2.2) / price(x) ** 0.92]));
    const month = SALES * p.weight, part = own.length && other.length ? (p.kind === 'dc' ? 0.68 : 0.3) : 1; for (const [l, s] of [[own, other.length ? part : 1], [other, own.length ? 1 - part : 1]]) { const v = sum(l, x => w.get(x) * price(x)); for (const x of l) { const n = month * s * w.get(x) / v; G.goods.push({ x, p, n }); (x.month ??= {})[p.werks] = n; x.need ??= {}; x.need[p.werks] = (x.need[p.werks] || 0) + n; const f = x.home.werks; if (x.type === 'FERT' && f !== p.werks) x.need[f] = (x.need[f] || 0) + n; } }
  }
  for (const l of [0, 1, 2, 3]) for (const x of all) if (x.level === l && x.need) { const f = x.home.werks, n = x.need[f] || 0; for (const i of x.items) if (!i.bulk) { i.x.need ??= {}; i.x.need[f] = (i.x.need[f] || 0) + n * i.menge * (1 + (i.ausch || 0) / 100); } }

  const at = {};
  all.sort((a, b) => a.from !== b.from ? a.from < b.from ? -1 : 1 : a.txt < b.txt ? -1 : 1); for (const x of all) { const base = TYPE[x.type][1]; at[base] = (at[base] ?? base - 1) + 1; x.matnr = pad(at[base], 18); }
  return { all, products, last: at };
}

// ---------- Writing ----------
const whole = u => ['EA', 'ST', 'SET', 'ROL'].includes(u), lot = n => n <= 1 ? 1 : n < 10 ? Math.round(n) : n < 100 ? Math.round(n / 5) * 5 : n < 1000 ? Math.round(n / 50) * 50 : Math.round(n / 500) * 500;
function master(sys, c) {
  const { db } = sys, G = sys.group, r = sys.rng.fork('group/05'), ins = (t, x) => db.insert(t, x), { all, products, last } = plan(sys, c), docs = [], start = c.start, eve = addDays(start, -1), P = new Map(G.plants.map(p => [p.werks, p])), truth = t => sys.truth?.push({ sub: 'master', ...t });
  const who = (d, job = 'master') => creator(c, r, d, job), doc = (date, user, cls, id, tcode, tab, key) => docs.push({ date, user, cls, id, tcode, tab, key });
  // Product hierarchy: a node for each line, below it the series
  let h = Math.max(0, ...db.select('T179', { STUFE: '1' }).map(x => +x.PRODH)); const node = new Map(), tree = (key, up, text) => { if (!node.has(key)) { const k = up ? up + pad([...node.keys()].filter(y => y.startsWith(key.split('|')[0] + '|')).length + 1, 5) : pad(++h, 5); node.set(key, k); put(sys, 'T179', { PRODH: k, STUFE: up ? '2' : '1' }); put(sys, 'T179T', { ...E, PRODH: k, VTEXT: text }); } return node.get(key); };
  for (const p of G.plants) if (p.line) { const L = LINES[p.line], k = tree(p.line, '', L.name + 's'); for (const [code, words] of L.series) tree(`${p.line}|${code}`, k, `${L.name} ${code} ${words}`.slice(0, 40)); }
  const prodh = x => x.type === 'FERT' ? node.get(`${x.line}|${x.series}`) : '0000200001';

  for (const x of all) {
    const [bklas, , ekgrp, dispo, store] = TYPE[x.type], by = who(x.from), own = x.level !== undefined, sold = x.type === 'FERT' || x.type === 'HAWA', pstat = x.type === 'FERT' ? 'KVEDLB' : sold ? 'KVEDLB' : 'KEDLB', gross = x.meins === 'KG' ? 1 : r3(x.kg * 1.04), per = fiscal(x.from < start ? eve : x.from), gewei = x.gewei ?? 'KG', slow = x.dead || x.idle, need = w => x.need?.[w] || 0; x.by = by;
    ins('MARA', { MATNR: x.matnr, ERSDA: x.from, ERNAM: by, VPSTA: pstat, PSTAT: pstat, MTART: x.type, MBRSH: 'M', MATKL: x.matkl, MEINS: x.meins, BRGEW: gross, NTGEW: r3(x.kg), GEWEI: gewei, MTPOS_MARA: sold ? 'NORM' : '', SPART: x.type === 'FERT' ? '00' : sold ? '01' : '', LVORM: x.flagged && x.type !== 'FERT' ? 'X' : '', ...(sold && { TRAGR: '0001', PRDHA: prodh(x) }), ...(x.drawing && { ZEINR: `${x.home.werks}-${pad(+x.matnr.slice(-5), 5)}`, ZEIVR: r.pick(['A', 'A', 'B', 'C']), ZEIFO: r.pick(['A3', 'A2', 'A4']) }) });
    ins('MAKT', { MATNR: x.matnr, ...E, MAKTX: x.txt, MAKTG: x.txt.toUpperCase() }); ins('MARM', { MATNR: x.matnr, MEINH: x.meins, UMREZ: 1, UMREN: 1, BRGEW: gross, GEWEI: gewei });
    if (x.meins === 'KG' && x.lot >= 1000) ins('MARM', { MATNR: x.matnr, MEINH: 'TO', UMREZ: 1000, UMREN: 1 }); if (x.meins === 'L' && x.lot >= 210) ins('MARM', { MATNR: x.matnr, MEINH: 'DR', UMREZ: 210, UMREN: 1 }); if (x.meins === 'EA' && x.lot >= 100) ins('MARM', { MATNR: x.matnr, MEINH: 'KAR', UMREZ: r.pick(x.lot >= 1000 ? [100, 200, 500] : [25, 50, 100]), UMREN: 1 });
    const days = r.pick([5, 7, 7, 10, 10, 14, 21, 30]); x.days = days;
    for (const w of x.werks) {
      const p = P.get(w), here = own && w === x.home.werks, n = need(w), pd = here || x.items === undefined && p.kind === 'factory' && (x.type === 'ROH' || x.type === 'VERP') && n > 0, value = n * (x.T || x.price || 0), size = here ? Math.max(1, lot(n * 14 / 30)) : x.lot, l = own && !here ? p.lgort.fin : p.lgort[store], abc = value > 4e5 ? 'A' : value > 6e4 ? 'B' : 'C'; if (here) x.size = size;
      const min = pd ? 0 : own ? Math.max(1, Math.round(n * 0.5)) : Math.max(1, Math.round(n ? n * (days + 12) / 30 : x.lot * r.int(20, 70) / 100)), noProfit = x.type === 'HAWA' && x.werks.length === 1 && +x.matnr % 611 === 7;
      ins('MARC', { MATNR: x.matnr, WERKS: w, PSTAT: pstat, EKGRP: here ? '' : own ? '001' : ekgrp, DISMM: slow && !here ? 'ND' : pd ? 'PD' : 'VB', DISPO: here ? { 0: '001', 1: '004' }[x.level] || '005' : p.kind === 'factory' ? dispo : '003', DISLS: here ? 'W2' : pd ? 'W2' : 'FX', MINBE: min, EISBE: pd && !here ? (whole(x.meins) ? Math.ceil(n * 8 / 30) : r2(n * 8 / 30)) : 0, BSTFE: pd || here ? 0 : x.lot || size, BSTMI: pd && !here ? Math.min(x.lot, Math.max(1, lot(n / 3))) : 0, BSTRF: here ? 1 : 0, LOSGR: here ? size : 0, PLIFZ: here ? 0 : own ? 4 : days, WEBAZ: here ? 0 : r.pick([0, 1, 1, 2]), BESKZ: here ? 'E' : 'F', SOBSL: own && !here ? 'P' + 'ABCDEFGHIJKLMNOP'[x.home.nr - 1] : '', DZEIT: here ? [5, 4, 5, 3][x.level] : 0, ...(here && { FEVOR: ['001', '001', '002', '003'][x.level], SHFLG: '2', SHZET: '0' + r.int(2, 4), RWPRO: x.level === 0 ? 'F14' : 'F10', RGEKZ: x.level === 3 ? '1' : '' }), ...(pd && !here && { RWPRO: 'F21' }), STEUC: x.hsn, PRCTR: noProfit ? '' : p.prctr, MTVFP: '02', LGPRO: own && !here ? '' : x.type === 'HAWA' ? '' : here && x.type !== 'FERT' ? p.lgort.raw : l, LGFSB: l, MAABC: abc, PERKZ: 'M', FHORI: '000', SBDKZ: '2', ...(sold && { LADGR: '0001', WZEIT: here ? 14 : 12 }), MMSTA: x.status || '', ...(x.status && { MMSTD: '20240601' }), LVORM: x.flagged ? 'X' : '', LFGJA: per.gjahr, LFMON: per.monat });
      ins('MARD', { MATNR: x.matnr, WERKS: w, LGORT: l, PSTAT: 'L', ERSDA: x.from, LFGJA: per.gjahr, LFMON: per.monat, LGPBE: x.type === 'ERSA' || x.type === 'HAWA' || r.chance(0.3) ? `${r.pick(['A', 'B', 'C', 'D', 'E', 'F'])}-${pad(r.int(1, 36), 2)}-${r.int(1, 6)}` : '' });
      const price = own ? 0 : r2(x.price * r.int(970, 1030) / 1000); (x.at ??= {})[w] = price;
      ins('MBEW', { MATNR: x.matnr, BWKEY: w, BWTAR: '', VPRSV: own ? 'S' : 'V', VERPR: price, PEINH: 1, BKLAS: bklas, LFGJA: per.gjahr, LFMON: per.monat, PSTAT: 'B', ...(own && { LAEPR: COST_DAY, EKALR: 'X', HKMAT: 'X' }) });
    }
    if (sold) { ins('MLAN', { MATNR: x.matnr, ALAND: 'IN', TAXM1: '1', TAXM2: '1', TAXM3: '1' }); for (const v of ['10', '20', '40']) ins('MVKE', { MATNR: x.matnr, VKORG: '1000', VTWEG: v, SKTOF: 'X', MTPOS: 'NORM', DWERK: x.werks[0], PRODH: prodh(x), KONDM: x.type === 'FERT' ? '01' : '02', KTGRM: x.type === 'FERT' ? '03' : '01', LVORM: x.flagged ? 'X' : '' }); }
    doc(x.from, by, 'MATERIAL', x.matnr, 'MM01', 'MARA', x.matnr); if (x.bad) truth({ kind: 'MATERIAL_BAD_UNIT', key: x.matnr, objects: [x.matnr], fact: `${x.txt} ${x.bad}`, expected: 'correct the weight unit', note: 'MARA-GEWEI' });
  }
  for (const [nr, from, to] of [['11', 11000000, 11999999], ['12', 21000000, 21999999], ['13', 31000000, 31999999], ['14', 71000000, 71999999]]) block(sys, 'MATERIALNR', nr, pad(from, 18), pad(to, 18), last[from] || 0);
  for (const s of new Set(all.map(x => x.hsn))) if (s) { put(sys, 'T604', { LAND1: 'IN', STAWN: s }); put(sys, 'T604T', { ...E, LAND1: 'IN', STAWN: s, TEXT1: HSN[s] || 'Parts of machines' }); }

  // ---------- Parts lists, routings, versions
  let stlnr = Math.max(20000, +db.query('SELECT MAX("STLNR") n FROM "STKO" WHERE "STLTY"=\'M\'')[0].n || 0), plnnr = Math.max(52000000, +db.query('SELECT MAX("PLNNR") n FROM "PLKO" WHERE "PLNTY"=\'N\'')[0].n || 0); const make = all.filter(x => x.level !== undefined);
  for (const x of make) {
    const p = x.home, w = p.werks, on = x.from < '20140501' ? '20140501' : x.from, by = who(on, 'planner'), nr = pad(++stlnr, 8), D = { DATUV: on, ANDAT: on, ANNAM: by }, B = { STLTY: 'M', STLNR: nr }; x.stlnr = nr;
    ins('STZU', { ...B, STLAN: '1', WRKAN: w, STLDT: on, ZTEXT: x.txt }); ins('MAST', { MATNR: x.matnr, WERKS: w, STLAN: '1', STLNR: nr, STLAL: '01', ANDAT: on, ANNAM: by }); ins('STKO', { ...B, STLAL: '01', STKOZ: 1, ...D, BMEIN: 'EA', BMENG: 1, STKTX: x.txt, STLST: x.closed ? '02' : '01', WRKAN: w });
    x.items.forEach((i, k) => { const t = i.x.type; ins('STPO', { ...B, STLKN: k + 1, STPOZ: k + 1, ...D, IDNRK: i.x.matnr, POSTP: 'L', POSNR: pad((k + 1) * 10, 4), MEINS: i.x.meins, MENGE: i.menge, AUSCH: i.ausch || 0, SCHGT: i.bulk ? 'X' : '', SANFE: 'X', SANKA: i.bulk ? '' : 'X', STKKZ: t === 'HALB' ? 'X' : '' }); ins('STAS', { ...B, STLAL: '01', STLKN: k + 1, STASZ: k + 1, ...D }); });
    doc(on, by, 'STUE', 'M' + nr, 'CS01', 'STKO', 'M' + nr + '01' + pad(1, 8)); if (!p.centres?.length) continue;
    const pl = x.plnnr = String(++plnnr), T = { PLNTY: 'N', PLNNR: pl }, at = f => { const [a, b, rate, mach] = WORK[f], l = p.centres.filter(y => a.test(y.arbpl)), z = l.length ? l : p.centres.filter(y => b.test(y.arbpl)); return [z.length ? r.pick(z) : p.centres[0], rate, mach]; };
    ins('PLKO', { ...T, PLNAL: '01', ZAEHL: 1, ...D, VERWE: '1', WERKS: w, STATU: '4', PLNME: 'EA', LOSBS: OPEN, VAGRP: x.type === 'FERT' ? '001' : '002', KTEXT: x.txt }); ins('MAPL', { MATNR: x.matnr, WERKS: w, ...T, PLNAL: '01', ZKRIZ: 1, ZAEHL: 1, ...D });
    x.ops.forEach(([f, t, setup, share], i) => { const [z, rate, mach] = at(f), lab = x.noTime ? 0 : Math.max(0.1, Math.round(x.budget * share / rate * r.int(92, 108) / 10) / 10); ins('PLAS', { ...T, PLNAL: '01', PLNFL: '000000', PLNKN: i + 1, ZAEHL: i + 1, ...D });
      ins('PLPO', { ...T, PLNKN: i + 1, ZAEHL: i + 1, ...D, VORNR: pad((i + 1) * 10, 4), STEUS: 'PP01', ARBID: z.arbid, OBJTY: 'A', WERKS: w, LTXA1: t, MEINH: 'EA', UMREN: 1, UMREZ: 1, BMSCH: 1, LAR01: 'SETUP', VGE01: 'MIN', VGW01: x.noTime ? 0 : Math.max(2, Math.round(Math.min(setup, lab * x.size * 0.3))), LAR02: 'MACH', VGE02: 'MIN', VGW02: r3(Math.round(lab * mach * 10) / 10), LAR03: 'LABOUR', VGE03: 'MIN', VGW03: lab, LOANZ: 1, ANZZL: 1, SPMUS: 'X', SPLIM: Math.max(1, Math.ceil(z.count / 3)), CKSELKZ: 'X' }); });
    ins('MKAL', { MATNR: x.matnr, WERKS: w, VERID: '0001', BDATU: NOW, ADATU: on, STLAL: '01', STLAN: '1', ...T, ALNAL: '01', BESKZ: 'E', BSTMI: 0, BSTMA: OPEN, TEXT1: 'Standard version', PRFG_F: '1', PRFG_R: '1', PRFG_S: '1', PRDAT: COST_DAY, ALORT: x.type === 'FERT' ? p.lgort.fin : p.lgort.raw });
    doc(on, by, 'PLAN', 'N' + pl, 'CA01', 'PLKO', 'N' + pl + '01' + pad(1, 8));
  }

  inspections(sys, c, all);

  // ---------- Standard prices from a cost estimate, lowest level first; then for the depots, which take over the cost of the factory
  forget(db); const run = new Map(G.plants.map(p => [p.werks, new Map()])), ctx = new Ctx(sys, 'CK40N', who('20240328', 'controller'), '20240328', '183000'); let kalnr = Math.max(110000000, +db.query('SELECT MAX("KALNR") n FROM "KEKO" WHERE "KALKA"=\'01\'')[0].n || 0);
  for (const level of [3, 2, 1, 0]) for (const x of make) if (x.level === level) {
    const w = x.home.werks, id = pad(++kalnr, 12); db.update('MBEW', { MATNR: x.matnr, BWKEY: w, BWTAR: '' }, { KALN1: id, KALNR: id }); const e = x.plnnr && x.from <= COST_DAY && estimate(ctx, { matnr: x.matnr, werks: w, date: COST_DAY, lot: x.size, run: run.get(w) });
    if (e) { saveEstimate(ctx, e, { date: COST_DAY, status: 'FR' }); run.get(w).set(x.matnr, e.split.map(v => v / e.lot)); x.price = r2(e.total / e.lot); } else x.price = r2((sum(x.items, i => i.bulk ? 0 : i.menge * i.x.price) + x.budget) * 1.03);
    if (x.typed) x.price = r2(x.price * x.typed); x.at[w] = x.price; setPrice(db, x.matnr, w, x.price, COST_DAY);
  }
  for (const x of products) for (const w of x.depots) { const id = pad(++kalnr, 12), e = takeOver(ctx, { matnr: x.matnr, werks: w, date: COST_DAY }); db.update('MBEW', { MATNR: x.matnr, BWKEY: w, BWTAR: '' }, { KALN1: id, KALNR: id }); if (e) saveEstimate(ctx, e, { date: COST_DAY, status: 'FR' }); x.at[w] = x.price; setPrice(db, x.matnr, w, x.price, COST_DAY); }
  forget(db); created(sys, r, docs);

  G.plan = all; const goods = G.goods;
  G.materials.push(...all.map(x => ({ matnr: x.matnr, werks: x.werks, type: x.type, txt: x.txt, meins: x.meins, matkl: x.matkl, price: x.price, level: x.level, lot: x.size || x.lot, plnnr: x.plnnr, bom: x.items?.map(i => ({ matnr: i.x.matnr, menge: i.menge, ...(i.bulk && { bulk: true }) })), from: x.from, need: x.need || {}, days: x.days, home: x.home.werks, ...(x.idle || x.dead ? { idle: true } : {}) }))); G.byMat = new Map(G.materials.map(x => [x.matnr, x]));
  G.goods = goods.map(({ x, p, n }) => ({ matnr: x.matnr, werks: p.werks, vkorg: '1000', price: 0, cost: x.at[p.werks], meins: x.meins, weight: n, month: r3(n), kind: x.type === 'FERT' ? 'own' : 'spare', lgort: p.lgort.fin, from: x.type === 'FERT' ? x.home.werks : p.werks })); // the price comes with the price records, in 06
}
function verify(sys, c, assert) {
  const { db } = sys, G = sys.group, none = (sql, m) => assert.deepEqual(db.query(sql).slice(0, 5), [], m), own = `"MATNR">='000000000071000000' AND "MATNR"<'000000000072000000'`, list = G.plants.map(p => `'${p.werks}'`).join();
  none(`SELECT "MATNR" FROM "MARA" WHERE ${own} AND "MATNR" NOT IN (SELECT "MATNR" FROM "MARC")`, 'material without a plant');
  none(`SELECT o."STLNR" FROM "STPO" o LEFT JOIN "MARA" a ON a."MANDT"=o."MANDT" AND a."MATNR"=o."IDNRK" WHERE o."STLNR">'00020000' AND a."MATNR" IS NULL`, 'part that does not exist');
  none(`SELECT c."MATNR",c."WERKS" FROM "MARC" c LEFT JOIN "MBEW" b ON b."MANDT"=c."MANDT" AND b."MATNR"=c."MATNR" AND b."BWKEY"=c."WERKS" AND b."BWTAR"='' LEFT JOIN "MARA" a ON a."MANDT"=c."MANDT" AND a."MATNR"=c."MATNR" WHERE c."WERKS" IN (${list}) AND a."MTART"<>'DIEN' AND (b."MATNR" IS NULL OR b."VPRSV"='S' AND b."STPRS"<=0)`, 'no price');
}
export default { customizing, master, verify };
