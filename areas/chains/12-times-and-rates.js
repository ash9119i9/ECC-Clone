// Topic 12: a time in the routing or the price of an activity is wrong. The cost estimate takes it over, the standard price is released, the stock is valued anew, sales works out its price from it, and every order leaves a large variance until somebody looks.
import { addDays, bagOf, day, daysBetween, plantOf, line, pad, r2, reader, spread, tables, works } from './factory-kit.js';

// Turned and ground pump parts sold as spares and small machines: text, weight, lot, parts, operations. at: the operation with the wrong time, wrong: what was typed for [machine, labour]
const TIMES = [
  { txt: 'Multistage shaft set MS-90', kg: 6, lot: 12, parts: [['Shaft blank 42 mm X20Cr13', 1180], ['Sleeve set MS-90', 460]], ops: [['LATHE-02', 'Turn', 40, 26, 24], ['GRIND-01', 'Grind bearing seats', 25, 18, 17], ['PACK-01', 'Pack', 5, 1, 3]], at: 0, wrong: t => t / 60 },
  { txt: 'Wear ring pair WR-200', kg: 4, lot: 20, parts: [['Bronze ring blank 200 mm', 940]], ops: [['LATHE-01', 'Turn both rings', 35, 22, 21], ['DRILL-01', 'Drill for pins', 10, 5, 5], ['PACK-01', 'Pack', 5, .5, 2]], at: 0, wrong: t => t * 10 },
  { txt: 'Impeller trimmed IM-250', kg: 11, lot: 10, parts: [['Impeller casting 250 mm', 2260]], ops: [['LATHE-02', 'Turn', 50, 31, 30], ['MILL-01', 'Balance by milling', 30, 19, 20], ['PACK-01', 'Pack', 5, 1, 4]], at: 1, wrong: t => t / 60 },
  { txt: 'Coupling half CH-110 bored', kg: 7, lot: 16, parts: [['Coupling blank 110 mm GG25', 690]], ops: [['LATHE-01', 'Bore to size', 30, 17, 16], ['MILL-02', 'Cut keyway', 25, 12, 12], ['PACK-01', 'Pack', 5, .5, 2]], at: 0, wrong: t => t * 6 },
  { txt: 'Bearing bracket BB-35', kg: 9, lot: 14, parts: [['Bracket casting BB-35', 1420], ['Oil level glass G 1/2', 96]], ops: [['MILL-01', 'Mill faces', 45, 28, 27], ['DRILL-01', 'Drill and tap', 20, 14, 14], ['PACK-01', 'Pack', 5, 1, 3]], at: 0, wrong: t => t / 10 },
  { txt: 'Diffuser machined DF-160', kg: 5, lot: 18, parts: [['Diffuser casting 160 mm', 1010]], ops: [['LATHE-02', 'Turn', 35, 24, 23], ['GRIND-01', 'Deburr vanes', 10, 11, 12], ['PACK-01', 'Pack', 5, .5, 3]], at: 0, wrong: t => t / 60 },
  { txt: 'Throttle bush TB-70', kg: 3, lot: 20, parts: [['Bush blank 70 mm bronze', 830]], ops: [['LATHE-01', 'Turn and bore', 30, 19, 18], ['DRILL-01', 'Drill oil holes', 10, 6, 6], ['PACK-01', 'Pack', 5, .5, 2]], at: 0, wrong: t => t * 7 },
  { txt: 'Seal chamber SC-120 milled', kg: 10, lot: 12, parts: [['Seal chamber casting 120 mm', 1560]], ops: [['MILL-02', 'Mill faces', 40, 25, 24], ['DRILL-01', 'Drill and tap', 15, 12, 12], ['PACK-01', 'Pack', 5, 1, 3]], at: 1, wrong: t => t * 10 },
];
// The time really changed
const FASTER = [
  { txt: 'Seal cover SC-75 machined', kg: 3, lot: 20, parts: [['Seal cover casting 75 mm', 520]], ops: [['LATHE-01', 'Turn', 30, 24, 23], ['DRILL-01', 'Drill', 10, 6, 6], ['PACK-01', 'Pack', 5, .5, 2]], at: 0, wrong: t => t * .25, way: 'fixture' },
  { txt: 'Motor stool MS-132', kg: 14, lot: 12, parts: [['Motor stool casting 132', 1680]], ops: [['MILL-02', 'Mill both flanges', 50, 36, 35], ['DRILL-01', 'Drill', 15, 9, 9], ['PACK-01', 'Pack', 5, 1, 3]], at: 0, wrong: t => t * .28, way: 'fixture' },
  { txt: 'Pump foot PF-80 welded', kg: 8, lot: 20, parts: [['Steel plate cut for PF-80', 640]], ops: [['ASSY-01', 'Weld', 20, 8, 19], ['GRIND-01', 'Grind seams', 5, 6, 8], ['PACK-01', 'Pack', 5, .5, 2]], at: 0, wrong: t => t / 60, way: 'caught' },
];
// Cells with a cost centre of their own, and what is made there. l: the activity whose price is planned wrongly, off: the wrong price from the right one
const CELLS = [['0000101110', 'Balancing cell', 'BAL-01', 'Balancing machine', [310, 690, 295]], ['0000101120', 'Honing and lapping', 'HONE-01', 'Honing machine', [290, 560, 300]], ['0000101130', 'Laser hardening', 'HARD-01', 'Laser hardening', [350, 1180, 310]], ['0000101140', 'Metal spraying', 'SPRAY-01', 'Spraying booth', [280, 640, 330]], ['0000101150', 'Gear cutting', 'GEAR-01', 'Gear hobbing machine', [330, 720, 305]], ['0000101160', 'Test rig for large pumps', 'RIG-01', 'Test rig 400 kW', [300, 860, 340]], ['0000101170', 'Water jet cutting', 'JET-01', 'Water jet machine', [270, 610, 280]], ['0000101180', 'Thread rolling', 'ROLL-01', 'Thread rolling machine', [260, 580, 290]], ['0000101190', 'Induction brazing', 'BRAZE-01', 'Brazing station', [300, 750, 320]]];
const RATES = [
  { cell: 0, txt: 'Balanced rotor BR-45', kg: 12, lot: 12, parts: [['Rotor blank BR-45', 1870]], ops: [['*', 'Balance in two planes', 20, 24, 24], ['PACK-01', 'Pack', 5, 1, 3]], l: 'MACH', off: v => v / 60 },
  { cell: 1, txt: 'Honed cylinder liner HL-80', kg: 7, lot: 16, parts: [['Liner casting 80 mm', 1090]], ops: [['*', 'Hone the bore', 25, 30, 29], ['PACK-01', 'Pack', 5, .5, 3]], l: 'LABOUR', off: v => v / 60 },
  { cell: 2, txt: 'Hardened shaft HS-50', kg: 9, lot: 14, parts: [['Shaft 50 mm C45 turned', 1360]], ops: [['*', 'Harden the seats', 30, 16, 17], ['PACK-01', 'Pack', 5, 1, 3]], l: 'MACH', off: v => v * 10 },
  { cell: 3, txt: 'Sprayed plunger SP-60', kg: 6, lot: 15, parts: [['Plunger blank 60 mm', 980], ['Chrome oxide powder for SP-60', 220]], ops: [['*', 'Spray and grind', 35, 28, 27], ['PACK-01', 'Pack', 5, 1, 3]], l: 'MACH', off: v => v / 100 },
  { cell: 4, txt: 'Timing gear pair TG-3', kg: 5, lot: 18, parts: [['Gear blank pair TG-3', 870]], ops: [['*', 'Cut the teeth', 40, 26, 25], ['PACK-01', 'Pack', 5, .5, 2]], l: 'MACH', off: v => v / 60 },
  { cell: 7, txt: 'Tie rod TR-24 rolled', kg: 4, lot: 20, parts: [['Bar cut 24 mm for TR-24', 540]], ops: [['*', 'Roll both threads', 25, 21, 20], ['PACK-01', 'Pack', 5, .5, 2]], l: 'MACH', off: v => v * 10 },
  { cell: 8, txt: 'Brazed impeller BI-125', kg: 5, lot: 14, parts: [['Impeller half pair BI-125', 1240]], ops: [['*', 'Braze and clean', 30, 23, 25], ['PACK-01', 'Pack', 5, 1, 3]], l: 'LABOUR', off: v => v / 100 },
];
const REAL = [
  { cell: 5, txt: 'Tested bare shaft pump TP-300', kg: 60, lot: 8, parts: [['Bare shaft pump 300 untested', 7400]], ops: [['*', 'Performance test', 40, 45, 44], ['PACK-01', 'Pack', 10, 2, 6]], l: 'MACH', off: v => v / 5.6 },
  { cell: 6, txt: 'Flange set cut CF-150', kg: 13, lot: 20, parts: [['Steel plate 20 mm for CF-150', 930]], ops: [['*', 'Cut the contour', 15, 34, 12], ['PACK-01', 'Pack', 5, .5, 3]], l: 'MACH', off: v => v * 5.4 },
];

function master(sys, c) {
  const r = sys.rng.fork('chains/12/master'), K = plantOf(sys, c, r), X = bagOf(sys, 12), v = [K.vendor('Castings'), K.vendor('Blanks')]; line(sys); X.cells = CELLS.map(x => K.cell(...x));
  const times = r.shuffle(TIMES).slice(0, r.int(3, 8)), rates = r.shuffle(RATES).slice(0, r.int(3, 7)); X.stories = [...times.map(s => ({ ...s, kind: 'time', way: 'slip' })), ...FASTER.map(s => ({ ...s, kind: 'time' })), ...rates.map(s => ({ ...s, kind: 'rate', way: 'slip' })), ...REAL.map(s => ({ ...s, kind: 'rate', way: 'real' }))];
  X.stories.forEach(s => { s.early = s === X.stories[0] || s === X.stories.find(x => x.kind === 'rate') || s === X.stories.find(x => x.way === 'caught') || s === X.stories.find(x => x.way === 'real') ? 1.8 : 0; });
  for (const s of X.stories) { s.at ??= 0; s.p = K.product({ ...s, ops: s.ops.map(o => o[0] === '*' ? [X.cells[s.cell].arbpl, ...o.slice(1)] : o), parts: s.parts.map(([txt, price], i) => [K.buy(v[i], { txt, price, meins: 'EA', kg: s.kg * .9, matkl: '01002', hsn: '7325' }), 1]), gain: r.int(128, 138) / 100, fixed: true }); }
  X.buyers = [K.customer(), K.customer(), K.customer()]; X.K = K;
}
const opening = sys => bagOf(sys, 12).K?.opening('Stock blanks');

const period = d => (+d.slice(4, 6) + 8) % 12 + 1, year = d => String(+d.slice(0, 4) - (+d.slice(4, 6) < 4 ? 1 : 0));
function history(h) {
  const { sys, rng: r, U } = h, X = bagOf(sys, 12), W = works(h, r), { at, ok, by } = W, eng = by.engineer[0], late = r.shuffle(X.stories.filter(s => !s.early)), when = spread(h, r, late.length + 1, 0, 205).slice(1); X.stories.filter(s => s.early).sort((a, b) => (a.way !== 'slip') - (b.way !== 'slip')).forEach((s, i) => { s.day = day(h, 9 + i * 4); }); late.forEach((s, i) => { s.day = when[i]; });
  for (const s of X.stories) {
    const { p, way } = s, T = s.kind === 'rate' && period(s.day) > 9 && !s.early ? addDays(s.day, 105) : s.day, sold = (e, o) => { let left = o.n; while (left > 0) { const n = Math.min(left, r.int(3, 7)); left -= n; at(addDays(e.date, r.int(1, 26)), f => W.sell(f, r.pick(X.buyers), p, n)); } }; s.day = T;
    let now = p.ops.map(o => [...o]); const make = d => W.lot(d, p, p.lot, { get real() { return now; }, then: sold }); for (let i = s.early ? 0 : -1; i < 8; i++) make(addDays(T, 2 + i * r.int(18, 21)));
    // Sales works out the list price anew from the cost it sees
    const list = e => { const v = Math.round(p.cost * p.gain / 5) * 5; if (Math.abs(v / p.list - 1) < .02) return; at(addDays(e.date, r.int(2, 7)), f => ok(f, 'VK11', by.master?.[0] ?? U.masterData[0], { kschl: 'PR00', vkorg: '1000', vtweg: '10', matnr: p.matnr, kbetr: v, datab: addDays(f.date, 1), datbi: '99991231' }) && (p.list = v)); };
    if (s.kind === 'time') {
      const o = p.ops[s.at], vornr = pad((s.at + 1) * 10, 4), two = x => Math.max(.1, Math.round(x * 10) / 10), set = (e, a, b) => ok(e, 'CA02', eng, { plnnr: p.plnnr, vornr, mach: two(a), labour: two(b) }), wrong = [s.wrong(o[3]), s.wrong(o[4])];
      at(T, e => { if (!set(e, ...wrong)) return; if (way === 'fixture') now = now.map((x, i) => i === s.at ? [...x.slice(0, 3), ...wrong] : x); if (way === 'caught') at(addDays(e.date, 1), f => set(f, o[3], o[4]), 9, 11); }, 10, 17); W.cost(addDays(T, r.int(3, 9)), p, list);
      if (way === 'slip') { const seen = addDays(T, s.early ? 78 : r.int(80, 125)); if (r.chance(.85)) at(seen, e => { set(e, o[3], o[4]); W.cost(addDays(e.date, r.int(3, 20)), p, list); }, 10, 17); else at(seen, e => set(e, o[3], o[4]), 10, 17); }
    } else {
      const { kostl } = X.cells[s.cell], row = y => sys.db.one('COST', { LEDNR: '00', OBJNR: `KL1000${kostl}${s.l}`, GJAHR: y, WRTTP: '01', VERSN: '000' }), months = y => Array.from({ length: 12 }, (_, i) => row(y)['TKG' + pad(i + 1, 3)]), plan = (e, f, to = 12) => { const y = year(e.date), m = months(y), from = period(e.date); return ok(e, 'KP26', by.costing[0], { gjahr: y, versn: '000', plans: [{ kostl, lstar: s.l, months: m.map((v, i) => i + 1 >= from && i < to ? r2(f(v)) : v) }] }); };
      let right; const old = e => { const m = months(year(e.date)); right = m[period(e.date) - 1]; };
      at(T, e => { old(e); plan(e, () => s.off(right)); if (way === 'real') { const k = right / s.off(right), t = p.ops[0]; now = now.map((x, i) => i ? x : [...x.slice(0, 3), Math.round(t[3] * k * .8 * 10) / 10, t[4]]); ok({ ...e, time: '181500' }, 'CA02', eng, { plnnr: p.plnnr, vornr: '0010', mach: now[0][3], labour: t[4] }); for (let y = +year(e.date) + 1; y < 2027; y++) at(e.date, f => ok(f, 'KP26', by.costing[0], { gjahr: String(y), versn: '000', plans: [{ kostl, lstar: s.l, months: months(String(y)).map(v => r2(s.off(v))) }] }), 16, 17); } }, 10, 15); // Put right in a later month than the wrong estimate, or the plan would no longer show what the estimate was made with
      const back = addDays(T, s.early ? r.int(24, 32) : r.int(40, 58)), rest = r.int(3, 9);
      W.cost(addDays(T, r.int(2, 6)), p, f => { list(f); if (way !== 'slip') return; const after = addDays(addDays(f.date.slice(0, 6) + '28', 5).slice(0, 6) + '01', rest); at(back > after ? back : after, e => { plan(e, () => right); const seen = addDays(e.date, r.int(75, 110)); at(seen, g => W.cost(addDays(g.date, 1), p, list)); }, 10, 15); });
    }
  }
}

/* The orders that were settled against a wrong standard price: received from the release of the wrong estimate to the release of the next one that is not wrong for the same reason (the yearly costing can repeat it) */
function trail(R, matnr, wrong, all, since, next, still = () => false) {
  const until = all.find(y => y.s === 'FR' && y.d > wrong.d && !still(y))?.d || '99991231', steps = [[wrong.d, wrong.step], [wrong.d, R.revalued(matnr, wrong.day)]]; let sum = 0, n = 0, off = 0;
  for (const o of R.orders(matnr).filter(o => o.got >= wrong.d && o.got < until && o.began >= since)) for (const x of R.settled(o.a)) { sum += x.value; n++; if (off++ < 6) steps.push([o.day, `AFKO:${o.a}`], [x.day, x.step]); }
  for (const k of R.q(`SELECT h."KNUMH" k,h."ERDAT" d FROM "KONH" h WHERE h."MANDT"='800' AND h."VAKEY"=? AND h."ERDAT">=? AND h."ERDAT"<? AND h."KSCHL"='PR00' ORDER BY 1 LIMIT 2`, '100010' + matnr, wrong.d, until)) steps.push([k.d, `KONH:${k.k}`]); for (const b of R.bills(matnr).filter(b => b.t === 'M' && b.d >= wrong.d && b.d < until).slice(0, 6)) steps.push([b.d, `VBRK:${b.v}`]); if (until < '99991231') steps.push([until, all.find(y => y.d === until).step]); if (next) steps.push(next);
  return { sum: r2(sum), n, steps: steps.filter(x => x[1]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1]) };
}
function derive(sys) {
  const R = reader(sys), { db, q } = R, done = new Set();
  // Routing: the labour time changed to a third or less, or to three times or more, and the hours that were really booked stayed at the old time
  const list = R.changes('PLAN', 'PLPO', 'VGW03').filter(c => /^N/.test(c.id)); for (const c of list) {
    const f = c.now / c.old; if (!(c.old > 0) || !(c.now > 0) || (f < 3 && f > 1 / 3)) continue; const nr = c.id.slice(1), node = +c.key.slice(12, 20), op = db.select('PLPO', { PLNTY: 'N', PLNNR: nr }).find(o => +o.PLNKN === node), key = `${nr}/${op?.VORNR}`; if (!op || done.has(key)) continue; const matnr = db.select('MAPL', { PLNTY: 'N', PLNNR: nr }, { limit: 1 })[0]?.MATNR; if (!matnr) continue;
    const back = list.find(x => x.id === c.id && x.key === c.key && x.nr > c.nr && Math.abs(x.now / c.old - 1) < .15), till = back?.day || '99991231', all = R.costings(matnr), wrong = all.find(k => k.s === 'FR' && k.made >= c.day && (k.made < till)); if (!wrong) { if (back) { done.add(key); R.decoy('ROUTING_TIME_SLIP', 'master', key, `Typed on ${c.day} and put right on ${till}, before any cost estimate used it`); } continue; }
    const real = q(`SELECT SUM(a."ISM03") m,SUM(a."LMNGA"+a."XMNGA") n FROM "AFPO" p JOIN "AFKO" o ON o."MANDT"=p."MANDT" AND o."AUFNR"=p."AUFNR" JOIN "AFVC" v ON v."MANDT"=o."MANDT" AND v."AUFPL"=o."AUFPL" AND v."VORNR"=? JOIN "AFRU" a ON a."MANDT"=v."MANDT" AND a."RUECK"=v."RUECK" AND a."STOKZ"='' WHERE p."MATNR"=? AND a."BUDAT">=?`, op.VORNR, matnr, wrong.d)[0]; if (!real.n) continue; const each = real.m / real.n;
    if (Math.abs(each / c.now - 1) < .35) { done.add(key); R.decoy('ROUTING_TIME_SLIP', 'master', key, `The operation really takes ${c.now} minutes now instead of ${c.old}: the confirmations of all orders since ${c.day} say so`); continue; }
    if (Math.abs(each / c.old - 1) > .35) continue; const t = trail(R, matnr, wrong, all, c.day, back && [back.day, `CDHDR:PLAN/N${nr}/${back.nr}`], y => y.made >= c.day && y.made < till); if (!t.n) continue; done.add(key);
    R.push('ROUTING_TIME_SLIP', 'master', key, [`CDHDR:PLAN/N${nr}/${c.nr}`, `PLPO:N/${nr}/${op.PLNKN}`, ...t.steps], t.sum, `The labour time went from ${c.old} to ${c.now} minutes on ${c.day}. The estimate of ${wrong.d} made ${wrong.price} the standard price, and ${t.n} settlements since then left ${t.sum}`, `The confirmations show ${r2(each)} minutes for one piece`);
  }
  // Activity price: some months in a row are at least five times lower or higher than the months before and after, which agree with each other
  const at = new Map(); for (const x of db.select('COST', { WRTTP: '01', VERSN: '000', GJAHR: ['2024', '2025', '2026'] }, { order: 'OBJNR, GJAHR' })) if (x.OBJNR.startsWith('KL')) { if (!at.has(x.OBJNR)) at.set(x.OBJNR, []); for (let m = 1; m <= 12; m++) at.get(x.OBJNR).push({ y: x.GJAHR, m, v: x['TKG' + pad(m, 3)] }); }
  for (const [obj, l] of at) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], f = b.v / a.v; if (!a.v || !b.v || (f > .2 && f < 5)) continue; const kostl = obj.slice(6, 16), lstar = obj.slice(16), key = `${kostl}/${lstar}/${b.y}`, end = l.findIndex((x, n) => n > i && Math.abs(x.v / a.v - 1) < .4); if (end < 0) { R.decoy('ACTIVITY_PRICE_SLIP', 'master', key, `From month ${b.m}/${b.y} the hour costs ${b.v} instead of ${a.v}, and it stays like this: the machine and its times changed too`); break; }
    const first = `${+b.y + (b.m > 9 ? 1 : 0)}${pad((b.m + 2) % 12 + 1, 2)}01`, last = l[end], stop = `${+last.y + (last.m > 9 ? 1 : 0)}${pad((last.m + 2) % 12 + 1, 2)}01`, used = q(`SELECT DISTINCT k."MATNR" m,k."KADKY" d FROM "CKIS" i JOIN "KEKO" k ON k."MANDT"=i."MANDT" AND k."BZOBJ"=i."BZOBJ" AND k."KALNR"=i."KALNR" AND k."KALKA"=i."KALKA" AND k."KADKY"=i."KADKY" WHERE i."TYPPS"='E' AND i."KOSTL"=? AND i."LSTAR"=? AND k."FEH_STA"='FR' AND k."KADKY">=? AND k."KADKY"<? ORDER BY 2,1`, kostl, lstar, first, stop); let sum = 0, n = 0; const steps = [];
    for (const u of used) { const all = R.costings(u.m), wrong = all.find(k => k.d === u.d), t = trail(R, u.m, wrong, all, stop); sum += t.sum; n += t.n; steps.push(...t.steps); }
    if (n) R.push('ACTIVITY_PRICE_SLIP', 'master', key, [`COST:00/${obj}/${b.y}`, ...steps], sum, `From ${first} to ${stop} an hour of ${lstar} costs ${b.v} instead of ${a.v}. ${used.length} standard prices were calculated with it, and since the price of the hour is right again ${n} orders were settled with ${r2(sum)}`, 'CKIS-GPREIS, COST-TKGnnn'); i = end;
  }
}

export default {
  needs: ['production', 'logistics', 'office', 'controlling'], kinds: ['ROUTING_TIME_SLIP', 'ACTIVITY_PRICE_SLIP'], master, opening, history, derive, tables,
  verify(sys, c, assert) {
    const X = bagOf(sys, 12); if (daysBetween(c.start, sys.now) < 700 || !sys.truth.length) return; const keyOf = s => s.kind === 'time' ? `${s.p.plnnr}/${pad((s.at + 1) * 10, 4)}` : `${X.cells[s.cell].kostl}/${s.l}/${year(s.day)}`, found = new Set(sys.truth.filter(t => /^(ROUTING_TIME|ACTIVITY_PRICE)_SLIP$/.test(t.kind)).map(t => t.key));
    assert.deepEqual(X.stories.filter(s => (s.way === 'slip') !== found.has(keyOf(s))).map(s => `${s.p.txt} ${s.way} ${s.day}`), [], 'every wrong time and rate is found by its definition, and no right one');
  },
};
