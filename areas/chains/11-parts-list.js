// Topic 11: a parts list is changed wrongly. The orders plan and book too much or too little of a part, the shelf and the books drift apart, the count finds it, and the next cost estimate gives the pump a wrong price.
import { addDays, bagOf, day, daysBetween, line, plantOf, r3, reader, spread, tables, works } from './factory-kit.js';

const PUMP = [['ASSY-01', 'Assemble the pump', 15, 2, 9], ['ASSY-02', 'Fit accessories', 10, 1, 6], ['TEST-01', 'Run on the test bed', 10, 5, 5]], SMALL = [['ASSY-02', 'Assemble', 10, 1, 7], ['ASSY-03', 'Check and pack', 5, .5, 3]];
/* Small pumps and sets in own numbers: text, weight, lot, operations, parts [text, unit, price, quantity in one piece, pack [unit, contents]], and which part is changed.
   slip: [part, wrong quantity as a function of the right one]. base: [old base quantity, new one], the quantities stay as they are. forget: a part falls out when another one is replaced */
const RANGE = [
  { txt: 'Hand pump HP-32 cast iron', kg: 14, lot: 20, ops: PUMP, parts: [['Pump body HP-32', 'EA', 910, 1], ['Gland packing 8 mm graphite', 'M', 145, 1.2], ['Hexagon bolt M10 x 45 zinc', 'EA', 9, 8]], slip: [1, n => n / 10] },
  { txt: 'Drum pump DP-25 stainless', kg: 9, lot: 16, ops: PUMP, parts: [['Pump tube DP-25', 'EA', 1480, 1], ['Hose clamp 25 mm A2', 'EA', 38, 4], ['Suction hose 25 mm', 'M', 164, 2.5]], slip: [1, n => n + 10] },
  { txt: 'Foot valve set FV-80', kg: 7.5, lot: 24, ops: SMALL, parts: [['Valve housing FV-80', 'EA', 620, 1], ['Valve flap rubber 80 mm', 'EA', 74, 2], ['Flange gasket DN 80 PTFE', 'EA', 96, 2]], base: [1, 10] },
  { txt: 'Pump control box CB-3', kg: 6, lot: 12, ops: SMALL, parts: [['Sheet steel enclosure CB-3', 'EA', 1350, 1], ['Control cable 5 x 1.5 mm', 'M', 118, 6, ['ROL', 100]], ['Cable gland M20', 'EA', 34, 5]], slip: [1, n => n / 100] },
  { txt: 'Grease pump GP-10', kg: 11, lot: 15, ops: PUMP, parts: [['Pump barrel GP-10', 'EA', 1120, 1], ['Lithium grease NLGI 2 for GP-10', 'KG', 385, .4], ['Follower plate GP-10', 'EA', 210, 1]], slip: [1, n => n * 10] },
  { txt: 'Strainer set SS-65', kg: 5, lot: 30, ops: SMALL, parts: [['Strainer basket 65 mm', 'EA', 440, 1], ['Bolt M12 x 50 A2 for strainer', 'EA', 27, 4], ['Gasket ring 65 mm EPDM', 'EA', 52, 2]], base: [10, 100] },
  { txt: 'Dosing pump kit DK-6', kg: 4, lot: 18, ops: SMALL, parts: [['Dosing head DK-6', 'EA', 1880, 1], ['Dosing tube 6 mm PTFE', 'M', 92, 3.5], ['Hose nipple 6 mm', 'EA', 41, 4]], slip: [1, n => n / 10] },
  { txt: 'Circulator CR-40 bronze', kg: 8, lot: 14, ops: PUMP, parts: [['Bronze housing CR-40', 'EA', 2350, 1], ['Mechanical seal 12 mm for CR-40', 'EA', 318, 1], ['Terminal cover with screws CR-40', 'EA', 86, 1]], forget: 1 },
  { txt: 'Sump pump SP-20 with float', kg: 10, lot: 16, ops: PUMP, parts: [['Pump housing SP-20', 'EA', 1290, 1], ['Float switch with 3 m cable', 'EA', 265, 1], ['O-ring set SP-20', 'EA', 58, 2]], forget: 1 },
  { txt: 'Well head set WH-150', kg: 12, lot: 12, ops: SMALL, parts: [['Well cap 150 mm', 'EA', 980, 1], ['Lifting eye M16', 'EA', 112, 2], ['Rubber seal ring 150 mm', 'EA', 176, 1]], forget: 2 },
  { txt: 'Pressure set PS-24 with tank', kg: 18, lot: 10, ops: PUMP, parts: [['Tank 24 litre with flange', 'EA', 1740, 1], ['Pressure switch 1 to 6 bar', 'EA', 395, 1], ['Pressure gauge 63 mm', 'EA', 182, 1]], forget: 2 },
  { txt: 'Fuel transfer pump FT-50', kg: 13, lot: 14, ops: PUMP, parts: [['Pump head FT-50', 'EA', 2140, 1], ['Bypass valve FT-50', 'EA', 286, 1], ['Copper seal 14 x 18', 'EA', 12, 6]], forget: 1 },
  { txt: 'Bilge pump BP-12 marine', kg: 3.5, lot: 24, ops: SMALL, parts: [['Moulded body BP-12', 'EA', 690, 1], ['Tinned cable 2 x 1 mm', 'M', 88, 2], ['Mounting screw A4 5 x 30', 'EA', 8, 6]], slip: [2, n => n + 60] },
  { txt: 'Hydrant riser set HR-80', kg: 17, lot: 12, ops: SMALL, parts: [['Riser pipe 80 mm flanged', 'EA', 1530, 1], ['Drain valve 1/2 inch HR-80', 'EA', 238, 1], ['Blank cap 80 mm', 'EA', 129, 1]], forget: 1 },
  { txt: 'Condensate pump CP-8', kg: 5, lot: 18, ops: PUMP, parts: [['Tank unit CP-8', 'EA', 1410, 1], ['Non-return valve 8 mm', 'EA', 147, 1], ['Sound pad CP-8', 'EA', 36, 4]], forget: 1 },
];
// Changes that look the same and are right
const FINE = [
  { txt: 'Garden pump GA-1', kg: 6, lot: 20, ops: SMALL, parts: [['Pump unit GA-1', 'EA', 1150, 1], ['Garden hose 19 mm', 'M', 46, 5], ['Hose coupling 19 mm', 'EA', 39, 2]], way: 'design', part: 1, to: n => n * .4 },
  { txt: 'Booster frame BF-2', kg: 22, lot: 10, ops: SMALL, parts: [['Welded frame BF-2', 'EA', 1980, 1], ['Rubber foot 40 mm', 'EA', 28, 4], ['Hexagon bolt M8 x 25 for BF-2', 'EA', 6, 12]], way: 'design', part: 1, to: () => 8 },
  { txt: 'Washdown pump WD-15', kg: 9, lot: 16, ops: PUMP, parts: [['Pump unit WD-15', 'EA', 1660, 1], ['Spiral hose 15 mm', 'M', 72, 4], ['Quick coupling 15 mm', 'EA', 66, 2]], way: 'caught', part: 1, to: n => n / 10 },
  { txt: 'Priming pot PP-50', kg: 8, lot: 20, ops: SMALL, parts: [['Cast pot PP-50', 'EA', 740, 1], ['Plug G 1/2 with seal', 'EA', 24, 3], ['Lid gasket PP-50', 'EA', 47, 1]], way: 'together', base: [1, 10] },
  { txt: 'Slurry pump liner set LS-80', kg: 16, lot: 12, ops: SMALL, parts: [['Rubber liner 80 mm', 'EA', 1240, 1], ['Clamp plate LS-80', 'EA', 155, 2], ['Spacer ring LS-80', 'EA', 68, 1]], way: 'left', part: 2 },
  { txt: 'Solar pump kit SK-1', kg: 12, lot: 12, ops: PUMP, parts: [['Pump unit SK-1', 'EA', 2560, 1], ['Plug connector pair MC4', 'EA', 94, 2], ['Dry-run sensor SK-1', 'EA', 330, 1]], way: 'back', part: 2 },
];
const REASON = ['Cheaper part of the same size', 'Old part no longer made', 'Asked for by assembly', 'Better fit at the flange'];

function master(sys, c) {
  const r = sys.rng.fork('chains/11/master'), K = plantOf(sys, c, r), X = bagOf(sys, 11), v = [K.vendor('Pump Parts'), K.vendor('Seals'), K.vendor('Fasteners')]; line(sys);
  const slips = r.shuffle(RANGE.filter(x => !x.forget)).slice(0, r.int(3, 8)), forgotten = r.shuffle(RANGE.filter(x => x.forget)).slice(0, r.int(3, 7)), fine = FINE.slice(); X.stories = [...slips.map(x => ({ ...x, way: 'slip' })), ...forgotten.map(x => ({ ...x, way: 'forgotten' })), ...fine];
  // The first story of each kind begins at once. The others follow over the two years, mixed
  X.stories.forEach((s, i) => { s.early = i === 0 || i === slips.length || s.way === 'back' || s.way === 'caught' ? 1.7 : 0; });
  for (const s of X.stories) { const parts = s.parts.map(([txt, meins, price, n, per], i) => [K.buy(v[Math.min(2, i)], { txt, meins, price, per, units: per && [per], kg: meins === 'EA' ? .3 : .1 }), n]); s.p = K.product({ ...s, base: s.base?.[0], parts, gain: r.int(134, 150) / 100 }); if (s.forget !== undefined) s.next = K.buy(v[0], { txt: s.parts[0][0] + ' type B', price: s.parts[0][2] * .93, meins: 'EA' }); if (s.way === 'back') s.next = K.buy(v[1], { txt: s.parts[2][0] + ' with plug', price: s.parts[2][2] * 1.08, meins: 'EA' }); }
  X.buyers = [K.customer(), K.customer(), K.customer(), K.customer()]; X.K = K;
}
const opening = sys => bagOf(sys, 11).K?.opening('Stock line parts');

function history(h) {
  const { sys, rng: r } = h, X = bagOf(sys, 11), W = works(h, r), { at, ok, by } = W, eng = by.engineer[0], late = r.shuffle(X.stories.filter(s => !s.early)), when = spread(h, r, late.length + 1, 0, 215).slice(1); X.stories.filter(s => s.early).forEach((s, i) => { s.day = day(h, 14 + i * 5); }); late.forEach((s, i) => { s.day = when[i]; });
  for (const s of X.stories) {
    const { p } = s, T = s.day, buyer = () => r.pick(X.buyers), part = s.slip?.[0] ?? s.forget ?? s.part, sold = (e, o) => { let left = o.n; while (left > 0) { const n = Math.min(left, r.int(4, 9)); left -= n; at(addDays(e.date, r.int(1, 24)), f => W.sell(f, buyer(), p, n)); } };
    for (let i = s.early ? 0 : -1; i < 7; i++) W.lot(addDays(T, (s.early ? 4 : 6) + i * r.int(21, 24)), p, p.lot, { then: sold });
    const parts = p.parts, said = (i, n) => { parts[i].said = n; }, note = e => ok(e, 'CC01', eng, { text: p.txt.slice(0, 28) + ': change', reason: r.pick(REASON), datuv: e.date }), old = parts.map(x => x.n);
    // Counting, correcting, costing again
    const after = fix => {
      const seen = addDays(T, r.int(50, 72)); if (r.chance(.75)) W.cost(addDays(T, r.int(16, 34)), p);
      W.count(seen, parts.map(x => x.m), m => m.shelf, (e, k) => {
        if (r.chance(.78)) at(addDays(e.date, r.int(6, 19)), f => { fix(f); W.cost(addDays(f.date, r.int(8, 40)), p); }); else W.count(addDays(e.date, r.int(55, 80)), parts.map(x => x.m), m => m.shelf, f => at(addDays(f.date, r.int(3, 9)), g => fix(g)));
      });
    }, calm = () => W.count(addDays(T, r.int(52, 74)), parts.map(x => x.m), m => m.shelf);
    if (s.way === 'slip' && s.slip) { const n = old[part], wrong = r3(s.slip[1](n)), base = p.base || 1, set = (e, v) => ok(e, 'CS02', eng, { matnr: p.matnr, idnrk: parts[part].m.matnr, menge: r3(v * base) }) && said(part, v); at(T, e => set(e, wrong), 10, 17); after(e => set(e, n)); }
    if (s.way === 'slip' && s.base) { const [a, b] = s.base, set = (e, v) => ok(e, 'CS02', eng, { matnr: p.matnr, bmeng: v }) && old.forEach((n, i) => said(i, n * a / v)); at(T, e => set(e, b), 10, 17); after(e => set(e, a)); }
    if (s.way === 'forgotten') {
      at(T, e => { const z = note(e); if (!z) return; const m = parts[0].m; W.fetch(e, s.next, p.lot * 2, 4); ok({ ...e, time: e.time.slice(0, 2) + '5930' }, 'CS02', eng, { matnr: p.matnr, idnrk: m.matnr, to: s.next.matnr, menge: old[0], aennr: z.aennr }) && ok({ ...e, time: e.time.slice(0, 2) + '5950' }, 'CS02', eng, { matnr: p.matnr, idnrk: parts[part].m.matnr, drop: true, aennr: z.aennr }) && (said(part, 0), s.next.shelf ||= 0, parts[0] = { m: s.next, n: old[0], said: old[0] }); }, 10, 15);
      after(e => { const z = note(e); if (z && ok({ ...e, time: e.time.slice(0, 2) + '5940' }, 'CS02', eng, { matnr: p.matnr, add: parts[part].m.matnr, menge: old[part], aennr: z.aennr })) said(part, old[part]); });
    }
    if (s.way === 'design') { const to = s.to(old[part]); at(T, e => { const z = note(e); if (z && ok({ ...e, time: e.time.slice(0, 2) + '5940' }, 'CS02', eng, { matnr: p.matnr, idnrk: parts[part].m.matnr, menge: to })) { said(part, to); parts[part].n = to; } }, 10, 17); calm(); W.cost(addDays(T, r.int(16, 34)), p); }
    if (s.way === 'caught') { const set = (e, v) => ok(e, 'CS02', eng, { matnr: p.matnr, idnrk: parts[part].m.matnr, menge: r3(v) }); at(T, e => set(e, s.to(old[part])) && at(addDays(e.date, 1), f => set(f, old[part]), 9, 11), 14, 17); calm(); }
    if (s.way === 'together') { const [a, b] = s.base; at(T, e => { let t = +e.time.slice(0, 2) * 3600; const run = x => ok({ ...e, time: `${e.time.slice(0, 2)}${String(10 + (t++ % 40)).padStart(2, '0')}20` }, 'CS02', eng, { matnr: p.matnr, ...x }); run({ bmeng: b }); parts.forEach(({ m, n }) => run({ idnrk: m.matnr, menge: r3(n * b / a) })); }, 10, 16); calm(); }
    if (s.way === 'left') { at(T, e => { const z = note(e); if (z && ok({ ...e, time: e.time.slice(0, 2) + '5940' }, 'CS02', eng, { matnr: p.matnr, idnrk: parts[part].m.matnr, drop: true, aennr: z.aennr })) { said(part, 0); parts[part].n = 0; } }, 10, 17); calm(); W.cost(addDays(T, r.int(16, 34)), p); }
    if (s.way === 'back') at(T, e => { const z = note(e); if (!z || !ok({ ...e, time: e.time.slice(0, 2) + '5940' }, 'CS02', eng, { matnr: p.matnr, idnrk: parts[part].m.matnr, drop: true, aennr: z.aennr })) return; at(addDays(e.date, 1), f => { W.fetch(f, s.next, p.lot * 2, 4); if (ok(f, 'CS02', eng, { matnr: p.matnr, add: s.next.matnr, menge: old[part], aennr: z.aennr })) parts[part] = { m: s.next, n: old[part], said: old[part] }; }, 9, 11); }, 14, 17);
  }
}

/* By definition: what one piece needs of a part by the parts list changed to less than 0.55 or more than 1.8 times, orders were made with it, and the next counts of the part find about what these orders booked too much or too little. */
function derive(sys) {
  const R = reader(sys), { db, q } = R, qty = R.changes('STUE', 'STPO', 'MENGE'), base = R.changes('STUE', 'STKO', 'BMENG'), gone = q(`SELECT s."STLNR" b,s."STLKN" k,s."DATUV" d,s."AENNR" z,s."ANDAT" day,s."STASZ" z2 FROM "STAS" s WHERE s."STLTY"='M' AND s."LKENZ"='X' AND s."DATUV">='20241201' AND s."STLNR" IN (SELECT "STLNR" FROM "MAST") ORDER BY s."DATUV",s."STLNR",s."STLKN"`);
  const node = x => x.key.slice(12, 20), heads = new Map(), ofBom = b => { if (!heads.has(b)) { const m = db.select('MAST', { STLNR: b }, { limit: 1 })[0]; heads.set(b, m && { matnr: m.MATNR, base: db.select('STKO', { STLTY: 'M', STLNR: b }, { limit: 1 })[0].BMENG || 1, items: db.select('STPO', { STLTY: 'M', STLNR: b }), orders: null }); } return heads.get(b); };
  // A value as it was on a day: what the next change after it found, else today's
  const was = (list, now, d, sure) => list.find(x => sure ? x.day > d : x.day >= d)?.old ?? now, done = new Set();
  const judge = (kind, b, H, c, nodes, till, bad) => {
    if (done.has(b)) return; H.orders ??= R.orders(H.matnr); const made = H.orders.filter(o => o.day >= c.day && o.day < till), hit = [], steps = [], counts = []; let amount = 0, match = 0, calm = 0;
    if (!made.length) { done.add(b); if (till < '99991231') R.decoy(kind, 'master', b, `Changed on ${c.day} and put right on ${till}, before any order was made with it`); return; }
    for (const n of nodes) {
      const l = R.counts(n.matnr).filter(x => x.day >= c.day), booked = r3(made.reduce((a, o) => a + (o.began > '0' && o.n ? o.n * (n.before - n.after) : 0), 0)); if (!l.length || !booked) continue; const diff = r3(l.reduce((a, x) => a + x.counted - x.book, 0)), made1 = made.filter(o => o.began <= l[0].day && o.n).reduce((a, o) => a + o.n * (n.before - n.after), 0);
      if (diff && -diff / made1 > .55 && -diff / booked < 1.6) { match++; amount += l.reduce((a, x) => a + x.value, 0); for (const x of l) if (x.counted !== x.book) counts.push([x.day, x.step], [x.bd, x.mat], [x.bd, x.fi]); } else if (Math.abs(diff) < .2 * Math.abs(booked)) calm++;
    }
    if (!match) { if (calm) { done.add(b); R.decoy(kind, 'master', b, `The parts list was changed on ${c.day}, and the counts agree with the new quantity: the product really changed`); } return; }
    done.add(b); for (const o of made.slice(0, 6)) { steps.push([o.day, `AFKO:${o.a}`]); const g = q(`SELECT "MBLNR" m,"MJAHR" y,"BUDAT_MKPF" d FROM "MSEG" WHERE "MANDT"='800' AND "AUFNR"=? AND "BWART"='261' ORDER BY 1 LIMIT 1`, o.a)[0]; if (g) steps.push([g.d, `MKPF:${g.m}/${g.y}`]); hit.push(...R.settled(o.a).slice(0, 1).map(s => [s.day, s.step])); }
    const wrong = R.costings(H.matnr).filter(k => k.s === 'FR' && k.made >= c.day && k.made < till); for (const k of wrong) { steps.push([k.d, k.step], [k.d, R.revalued(H.matnr, k.day)]); const next = R.costings(H.matnr).find(y => y.s === 'FR' && y.d > k.d)?.d || '99991231'; for (const x of R.bills(H.matnr).filter(x => x.t === 'M' && x.d >= k.d && x.d < next).slice(0, 5)) steps.push([x.d, `VBRK:${x.v}`]); }
    const chain = [...bad, ...[...steps, ...counts, ...hit.slice(0, 4), ...c.end || []].filter(x => x[1]).sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0).map(x => x[1])];
    R.push(kind, 'master', b, chain, amount, `${c.what} on ${c.day}. ${made.length} orders were made with it, and the counts found ${counts.length / 3} differences`, wrong.length ? 'The standard price was calculated with the wrong list as well' : 'CDHDR class STUE, RESB, ISEG');
  };
  for (const b of new Set([...qty, ...base].map(x => x.id.slice(1)))) {
    const H = ofBom(b); if (!H) continue; const heads = base.filter(x => x.id === 'M' + b), mine = qty.filter(x => x.id === 'M' + b), per = (i, d, sure) => was(mine.filter(x => +node(x) === +i.STLKN), i.MENGE, d, sure) / was(heads, H.base, d, sure);
    for (const c of [...heads, ...mine].sort((x, y) => x.nr < y.nr ? -1 : 1)) {
      if (!c.old || !c.now || (c.now / c.old > .55 && c.now / c.old < 1.8)) continue; const list = heads.includes(c) ? H.items : H.items.filter(i => +i.STLKN === +node(c)), nodes = list.map(i => ({ matnr: i.IDNRK, before: per(i, c.day), after: per(i, c.day, true) })), step = `CDHDR:STUE/M${b}/${c.nr}`;
      const same = nodes.every(n => Math.abs(n.after / n.before - 1) < .02), back = (heads.includes(c) ? heads : mine.filter(x => node(x) === node(c))).find(x => x.nr > c.nr && Math.abs(x.now / c.old - 1) < .1); if (same) { if (back) judge('BOM_QUANTITY_SLIP', b, H, c, nodes, back.day, []); else if (!done.has(b)) { done.add(b); R.decoy('BOM_QUANTITY_SLIP', 'master', b, `Base quantity and items were changed together on ${c.day}: one piece needs what it needed before`); } continue; }
      judge('BOM_QUANTITY_SLIP', b, H, { ...c, what: `${heads.includes(c) ? 'The base quantity' : 'The quantity of ' + nodes[0].matnr.replace(/^0+/, '')} went from ${c.old} to ${c.now}`, end: back && [[back.day, `CDHDR:STUE/M${b}/${back.nr}`]] }, nodes, back?.day || '99991231', [step, heads.includes(c) ? `STKO:M/${b}/01` : `STPO:M/${b}/${node(c)}`]);
    }
  }
  // Items that ended without another one in their place
  for (const g of gone) {
    const H = ofBom(g.b), i = H?.items.find(x => +x.STLKN === +g.k); if (!i || H.items.some(x => +x.VGKNT === +g.k && x.DATUV <= g.d) || done.has(g.b)) continue; const again = H.items.filter(x => x.IDNRK === i.IDNRK && x.DATUV > g.d)[0], other = H.items.find(x => x.IDNRK !== i.IDNRK && x.DATUV >= g.d && x.DATUV <= addDays(g.d, 3) && !+x.VGKNT);
    const nr = d => q(`SELECT "CHANGENR" n FROM "CDHDR" WHERE "MANDANT"='800' AND "OBJECTCLAS"='STUE' AND "OBJECTID"=? AND "UDATE"=? ORDER BY 1 DESC LIMIT 1`, 'M' + g.b, d)[0]?.n, a = nr(g.day), z = again && nr(again.ANDAT);
    if (other && !R.orders(H.matnr).some(o => o.day >= g.d && o.day < other.DATUV)) { done.add(g.b); R.decoy('BOM_PART_FORGOTTEN', 'master', g.b, `The new part ${other.IDNRK.replace(/^0+/, '')} came into the list on ${other.DATUV}, before the next order`); continue; }
    judge('BOM_PART_FORGOTTEN', g.b, H, { day: g.d, what: `Part ${i.IDNRK.replace(/^0+/, '')} fell out of the list with change ${g.z}`, end: again && z && [[again.DATUV, `CDHDR:STUE/M${g.b}/${z}`]] }, [{ matnr: i.IDNRK, before: i.MENGE / H.base, after: 0 }], again?.DATUV || '99991231', [a && `CDHDR:STUE/M${g.b}/${a}`, `STAS:M/${g.b}/01/${g.k}/${g.z2}`, `AENR:${g.z}`]);
  }
}

export default {
  needs: ['production', 'logistics', 'office'], kinds: ['BOM_QUANTITY_SLIP', 'BOM_PART_FORGOTTEN'], master, opening, history, derive, tables,
  verify(sys, c, assert) {
    const X = bagOf(sys, 11); if (daysBetween(c.start, sys.now) < 700) return; const l = X.stories.filter(s => s.way === 'slip' || s.way === 'forgotten'), found = new Set(sys.truth.filter(t => /^BOM_(QUANTITY_SLIP|PART_FORGOTTEN)$/.test(t.kind)).map(t => t.key)); if (sys.truth.length) assert.deepEqual(l.filter(s => !found.has(s.p.stlnr)).map(s => `${s.p.txt} ${s.day}`), [], 'every wrong change is found by its definition');
    assert.ok(!sys.truth.some(t => /^BOM_(QUANTITY_SLIP|PART_FORGOTTEN)$/.test(t.kind) && X.stories.some(s => s.p.stlnr === t.key && !l.includes(s))), 'a right change is no answer');
  },
};
