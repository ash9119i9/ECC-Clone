// Topic 15: the preventive maintenance of a machine stops, because its plan was locked or its calls were skipped again and again. The machine breaks down several times, production orders wait for it, deliveries are late, customers want money for it and pieces are bought outside for more than they cost here.
import { addDays, bagOf, day, daysBetween, line, plantOf, r2, reader, spread, tables, work, works, DONE, PLANT } from './factory-kit.js';
import { balance } from '../co.js';

const [ENDED, SKIPPED] = ['PLAN_ENDED_MACHINE_DOWN', 'PLAN_SKIPPED_MACHINE_DOWN'], CYCLE = { 30: 'Monthly service', 60: 'Two-monthly service', 90: 'Quarterly service' };
/* machine [work centre, text, equipment type, value], product [text, kg, price of the main part], minutes at the machine for one piece, cycle of the plan in days, pieces in a lot.
   money: what the breakdowns cost: credit (customers take something off for the delay), buy (finished pieces from outside), both */
const DOWN = [
  { machine: ['BORE-01', 'Boring mill', 'MILL', 5200000], product: ['Pump housing PH-125', 58, 2900], mins: 34, days: 30, lot: 8, money: 'both' },
  { machine: ['LATHE-05', 'Vertical lathe', 'LATHE', 4600000], product: ['Discharge cover DC-200', 41, 2100], mins: 26, days: 30, lot: 10, money: 'both' },
  { machine: ['GEAR-03', 'Gear hobber', 'MILL', 3900000], product: ['Pinion shaft assembly PS-24', 9, 1450], mins: 41, days: 60, lot: 12, money: 'buy' },
  { machine: ['PRESS-02', 'Hydraulic press', 'HYDR', 1700000], product: ['Pressed guard PG-3', 6, 480], mins: 7, days: 60, lot: 30, money: 'credit' },
  { machine: ['HONE-02', 'Honing machine', 'GRIND', 2300000], product: ['Cylinder liner CL-80', 13, 1750], mins: 22, days: 30, lot: 12, money: 'both' },
  { machine: ['DRILL-04', 'Deep hole drill', 'DRILL', 1450000], product: ['Hollow shaft HS-60', 19, 1980], mins: 29, days: 60, lot: 9, money: 'credit' },
  { machine: ['MILL-06', 'Machining centre', 'MILL', 6800000], product: ['Valve block VB-16', 17, 2350], mins: 38, days: 30, lot: 10, money: 'buy' },
  { machine: ['BAL-03', 'Balancing machine', 'LATHE', 1900000], product: ['Balanced rotor BR-150', 24, 3100], mins: 18, days: 60, lot: 8, money: 'both' },
  { machine: ['LATHE-07', 'Facing lathe', 'LATHE', 3300000], product: ['Suction flange SF-150', 21, 1620], mins: 19, days: 30, lot: 12, money: 'credit' },
  { machine: ['MILL-08', 'Bed mill', 'MILL', 4100000], product: ['Motor bracket MB-90', 15, 1380], mins: 25, days: 30, lot: 10, money: 'both' },
  { machine: ['GRIND-05', 'Internal grinder', 'GRIND', 2700000], product: ['Ground sleeve GS-55', 4, 910], mins: 17, days: 60, lot: 16, money: 'buy' },
  { machine: ['DRILL-05', 'Radial drill', 'DRILL', 980000], product: ['Drilled cover plate CP-300', 26, 1240], mins: 21, days: 60, lot: 10, money: 'both' },
];
// way: gone = the plan was locked because the machine was taken out of use, new = another plan took its place, quiet = calls were skipped and nothing happened, kept = it broke down just as often although every service was done
const FINE = [
  { machine: ['SHAPE-01', 'Slotting machine', 'DRILL', 420000], product: ['Keyed hub KH-40', 5, 620], mins: 24, days: 90, lot: 10, way: 'gone' },
  { machine: ['LATHE-06', 'Turning cell', 'LATHE', 5100000], product: ['Stub shaft SS-35', 8, 890], mins: 16, days: 60, lot: 12, way: 'new' },
  { machine: ['GRIND-04', 'Centreless grinder', 'GRIND', 2100000], product: ['Ground pin set GP-10', 3, 540], mins: 9, days: 30, lot: 20, way: 'quiet' },
  { machine: ['MILL-07', 'Portal mill', 'MILL', 7400000], product: ['Base frame BF-90', 88, 3400], mins: 44, days: 30, lot: 7, way: 'kept', money: 'both' },
];

function master(sys, c) {
  const r = sys.rng.fork('chains/15/master'), K = plantOf(sys, c, r), X = bagOf(sys, 15), rough = K.vendor('Rough Castings'), small = K.vendor('Hardware'); line(sys); X.K = K;
  // The first of each kind begins at once and needs a monthly service
  const short = r.shuffle(DOWN.filter(s => s.days === 30 && s.money === 'both')).slice(0, 2), rest = r.shuffle(DOWN.filter(s => !short.includes(s))), n = r.int(3, 6), m = r.int(3, 6), locked = [short[0], ...rest.slice(0, n - 1)], skipped = [short[1], ...rest.slice(n - 1, n + m - 2)];
  X.stories = [...locked.map((s, i) => ({ ...s, way: 'locked', first: !i })), ...skipped.map((s, i) => ({ ...s, way: 'skipped', first: !i })), ...FINE.map(s => ({ ...s, first: s.way === 'quiet' }))]; X.buyers = Array.from({ length: 7 }, () => K.customer()); X.makers = [K.vendor('Pump Components'), K.vendor('Engineering Works')];
  for (const s of X.stories) {
    const [arbpl, text, eqart, value] = s.machine, [txt, kg, price] = s.product; s.m = K.machine({ arbpl, text, eqart, value, days: s.days, planned: CYCLE[s.days], next: addDays(c.start, s.first ? 8 : r.int(4, s.days)) });
    s.p = K.product({ txt, kg, lot: s.lot, both: true, reach: .3, parts: [[K.buy(rough, { txt: `Blank for ${txt}`, price, meins: 'EA', kg: r2(kg * 1.2), hsn: '7325' }), 1], [K.buy(small, { txt: `Fixing set ${txt.split(' ').at(-1)}`, price: r.int(35, 160), meins: 'EA', kg: .2 }), 1]], ops: [[arbpl, 'Machine', 30, s.mins, s.mins], ['ASSY-01', 'Fit and check', 5, 1, 12]], gain: 1.4 });
    if (s.money === 'buy' || s.money === 'both') { s.maker = r.pick(X.makers); s.rate = r2(s.p.cost * r.int(128, 165) / 100); s.goods = { matnr: s.p.matnr, werks: PLANT, lgort: DONE, meins: 'EA', matkl: '07001' }; K.offer(s.maker, s.goods, s.rate); }
  }
}
// The normal work knows the machines, so that whoever finds a service order of theirs can do it. They have no spare parts, so nothing happens to them by chance
const opening = sys => { const X = bagOf(sys, 15); X.K?.opening('Stock machined parts', 1.3); for (const { m } of X.stories || []) sys.master.maintenance.equipment.push(m.known = { equnr: m.equnr, eqart: m.eqart, werks: PLANT, group: m.group, text: m.name, off: false, weight: 0, spares: [] }); };

function history(h) {
  const { sys, rng: r, U, c } = h, { db } = sys, X = bagOf(sys, 15), W = works(h, r), { at, ok, S, by } = W, tech = () => r.pick(by.pmtech.slice(0, -1)), chief = () => r.pick(by.pmsuper), master = () => r.pick(by.pmmaster);
  // The hours of two workers, both there on that day
  const hours = (e, aufnr, from, to, text) => { let one; for (const k of [0, 1]) { const n = r.int(from, to) / 2; ok(e, 'IW41', tech(), { aufnr, hours: n, pernr: one = W.mechanic(e.date, n, one), budat: e.date, final: !!k, text }); } };
  for (const kind of ['locked', 'skipped']) { const l = X.stories.filter(s => s.way === kind), when = spread(h, r, l.length, 2, 260); l.forEach((s, i) => { s.day = when[i]; }); } X.stories.find(s => s.way === 'quiet').day = day(h, 2); const fine = X.stories.filter(s => !s.day); spread(h, r, fine.length + 1, 0, 230).slice(1).forEach((d, i) => { fine[i].day = d; });
  // Hours, completion and settlement of a maintenance order
  const closeUp = (d, aufnr) => at(d, e => { if (!ok(e, 'IW32', chief(), { aufnr, do: 'teco' })) return; const end = addDays(addDays(e.date.slice(0, 6) + '28', 5).slice(0, 6) + '01', -1); at(addDays(end, 5), f => { if (balance(db, 'OR' + aufnr)) ok({ ...f, user: U.batch }, 'KO88', U.batch, { aufnr, budat: end }); }, 5, 6); at(addDays(end, 40), f => { if (!balance(db, 'OR' + aufnr)) ok(f, 'IW38', by.pmplanner[0], { orders: [aufnr] }); }, 16, 18); }, 15, 17);
  for (const s of X.stories) {
    const { m, p, way } = s, T = s.day, bad = ['locked', 'skipped', 'kept'].includes(way), B = s.first ? [36] : [r.int(way === 'locked' ? s.days + 12 : s.days * 2 + 8, s.days * 2 + 40)], count = !bad ? 0 : r.int(3, s.first ? 3 : 5), crowd = r.shuffle(X.buyers).slice(0, 4); let turn = 0, code = r.int(0, 5), until = ''; while (B.length < count) B.push(B.at(-1) + (s.first ? r.int(10, 12) : r.int(13, 24)));
    s.end = addDays(T, (bad ? B.at(-1) : s.days * 2 + 10) + r.int(12, 24)); const x = () => crowd[turn++ % crowd.length];
    // ---- The plan: every date is called, unless the plan is locked or the date is skipped. In the full system the nightly job has called it before
    const tend = (plan, d) => { const due = addDays(d, -Math.min(5, Math.floor(m.days * .1))); if (due > h.last) return; const next = () => tend(plan, addDays(d, m.days));
      if ((way === 'skipped' || way === 'quiet') && d >= T && d < s.end) return at(addDays(due, -3), e => ok(e, 'IP10', plan.by ||= master(), { warpl: plan.warpl, skip: true }) && next(), 10, 16);
      at(due, e => { if (plan.locked) return; for (const o of ok({ ...e, user: U.batch }, 'IP30', U.batch, { warpl: plan.warpl })?.orders || []) at(addDays(e.date, r.int(1, 4)), f => { hours(f, o.aufnr, 4, 9, 'Done as planned'); closeUp(addDays(f.date, r.int(0, 3)), o.aufnr); }, 9, 13); next(); }, 6, 7); };
    const plan = { warpl: m.warpl }; tend(plan, m.next); const fresh = d => at(d, e => { const u = master(), n = ok(e, 'IP41', u, { equnr: m.equnr, text: `${CYCLE[m.days]} ${m.name}`.slice(0, 40), days: m.days, sort: CYCLE[m.days].toUpperCase() }), first = addDays(e.date, r.int(8, 16)); if (n && ok(e, 'IP10', u, { warpl: n.warpl, date: first })) tend({ warpl: n.warpl }, first); }, 10, 16);
    if (['locked', 'gone', 'new'].includes(way)) at(T, e => { if (ok(e, 'IP02', master(), { warpl: m.warpl, locked: true })) plan.locked = true; if (way === 'gone') at(addDays(e.date, r.int(1, 6)), f => { if (ok(f, 'IE02', master(), { equnr: m.equnr, inactive: true })) m.known.off = true; }); }, 10, 16); if (way === 'new') fresh(T); if (way === 'locked' && r.chance(.6)) fresh(s.end);
    // ---- A breakdown: report, repair order, hours, the machine runs again
    const stop = (e, days) => {
      const i = code = (code + r.int(1, 2)) % 6, parts = ['Spindle', 'Bearing', 'Gearbox', 'Belt', 'Tool turret', 'Guideway'], what = ['Vibration', 'Noise', 'Overheating', 'Broken', 'Worn out', 'Out of alignment'], group = m.group === 'MECHANIC' ? { group: 'MECHANIC', fecod: `00${i + 1}0`, oteil: `00${i + 1}0` } : { group: m.group, fecod: `00${i + 1}0`, oteil: `00${i + 1}0` }, text = m.group === 'MECHANIC' ? what[i] : 'Stopped', end = until = work(h, addDays(e.date, days)), n = ok(e, 'IW24', tech(), { equnr: m.equnr, qmtxt: `${text}, ${m.name}`.slice(0, 40), priok: '1', breakdown: true, ausvn: e.date, auztv: e.time, ...group, urcod: way === 'kept' ? r.pick(['0070', '0040']) : r.pick(['0020', '0010', '0050']), task: '0020', fetxt: r.pick(['Stopped during work', 'Reported by operator', '']) }); if (!n) return;
      at(e.date, f => { const o = ok(f, 'IW31', chief(), { auart: 'PM01', equnr: m.equnr, ktext: `${text}, ${m.name}`.slice(0, 40), priok: '1', gstrp: f.date, gltrp: end, qmnum: n.qmnum, ops: [{ text: `Repair ${m.group === 'MECHANIC' ? parts[i].toLowerCase() : 'machine'}`, hours: r.int(6, 16), persons: 2 }], release: true }); if (!o) return;
        at(end, g => { hours(g, o.aufnr, 8, 16, 'Repaired and tested'); ok({ ...g, time: '123000' }, 'IW22', chief(), { qmnum: n.qmnum, ausbs: end, auztb: '121500' }); closeUp(addDays(end, r.int(0, 4)), o.aufnr); }, 11, 11); }, 12, 13);
    };
    // ---- Production. The first operation needs the machine
    const lot = (d, more) => W.lot(d, p, s.lot, { stop: (e, i, go) => !i && until > e.date && (go(until), true), ...more }), usual = d => lot(d, { then: (e, o) => { let left = o.n; while (left > 0) { const n = Math.min(left, r.int(2, Math.ceil(s.lot / 3))); left -= n; at(addDays(e.date, r.int(1, 14)), f => W.sell(f, x(), p, n)); } } });
    // An order that is delivered when the pieces are there, and what the customer takes off when they are late. In the full system the nightly runs may have delivered or billed it, in two parts too: what was in stock on time, the rest late
    const flow = (v, t) => [...new Set(db.select('VBFA', { VBELV: v, VBTYP_N: t }, { order: 'VBELN' }).map(x => x.VBELN))], parts = a => flow(a.vbeln, 'J').map(vl => ({ ...a, vl, vf: flow(vl, 'M').find(b => !db.one('VBRK', { VBELN: b }).FKSTO), menge: db.select('LIPS', { VBELN: vl }).reduce((n, x) => n + x.LFIMG, 0) }));
    const send = (e, a) => { p.stock -= a.n; const done = (f, o) => { const g = db.one('LIKP', { VBELN: o.vl }).WADAT_IST; if (s.money === 'buy' || g <= a.vdatu) return S.pay(f, o, r.int(24, 41)); claim(f, o, daysBetween(a.vdatu, g)); }, wait = (d, n) => at(d, f => { const l = parts(a), all = l.every(x => x.vf) && l.reduce((n, x) => n + x.menge, 0) >= a.n; if (n && !all) return wait(addDays(d, 4), n - 1); for (const x of l) if (x.vf) done(f, x); }); if (flow(a.vbeln, 'J').length) return wait(addDays(e.date, 3), 9); S.ship(e, a, r.int(1, 3), (f, o) => S.bill(f, o, done)); };
    const claim = (e, o, late) => at(addDays(e.date, r.int(7, s.first ? 12 : 20)), f => { const net = db.one('VBRK', { VBELN: o.vf }).NETWR, z = ok(f, 'VA01', S.rep(o.x), { auart: 'G2', vgbel: o.vf, augru: '105', bstnk: `${r.pick(['LATE', 'DELAY', 'LD'])} ${r.int(1000, 9999)}`, text: `Delivered ${late} days late`, items: [{ vgpos: '000010', menge: 1, netpr: r2(net * r.int(40, 110) / 1000) }] }); if (z) W.credit(addDays(f.date, r.int(3, 9)), o, z.vbeln); });
    const wanted = (d, n, vdatu, then) => S.order(d, x(), [{ matnr: p.matnr, menge: n }], { vdatu }, (f, a) => { Object.assign(a, { n, vdatu }); then?.(a); });
    if (bad) {
      B.forEach((b, i) => { const d = addDays(T, b), days = r.int(7, 10);
        if (i < 2) return lot(addDays(d, -4), { made: (e, o) => { wanted(addDays(e.date, 1), o.n, work(h, addDays(o.begins, r.int(7, 8))), a => { o.sale = a; }); at(o.begins, f => stop(f, days), 8, 11); }, then: (e, o) => { if (o.sale) send(e, o.sale); } });
        at(d, e => stop(e, days), 8, 11); if (i === 2 && s.maker) { const n = Math.ceil(s.lot * .7); let sale; wanted(addDays(d, -3), n, work(h, addDays(d, r.int(5, 9))), a => { sale = a; });
          at(addDays(d, 1), e => W.order(e, s.maker, [{ m: s.goods, menge: n }], (f, o) => at(addDays(f.date, r.int(5, 8)), g => { if (!W.receive(g, o)) return; p.stock += n; at(addDays(g.date, r.int(2, 5)), y => W.bill(y, o)); if (sale) send(g, sale); }), 7), 12, 15); } });
      if (!s.first) for (const d of [-62, -28]) usual(addDays(T, d + r.int(-6, 6))); for (const d of [16, 58, 110]) usual(addDays(s.end, d + r.int(-6, 9)));
    } else { for (const d of way === 'gone' ? [-95, -50] : [-60, -20, 25, 70, 120].slice(s.first ? 2 : 0)) usual(addDays(T, d + r.int(-6, 6))); if (way === 'new') at(addDays(T, r.int(40, 70)), e => stop(e, 2), 8, 11); }
  }
}

/* The machine of a work centre (ILOA-PPSID) lost its preventive service: the plan was locked while the machine stayed in use, or two calls or more were skipped. Until the next service it broke down three times or more, production orders on it were finished late, and either customers got credit memos for late deliveries of these products or the products were bought outside above the standard price */
function derive(sys) {
  const R = reader(sys), { db, q } = R;
  for (const m of q(`SELECT p."WARPL" w,p."LVORM" shut,p."ERSDT" made,i."EQUNR" e,l."PPSID" c,t."EQKTX" name FROM "MPLA" p JOIN "MPOS" i ON i."MANDT"=p."MANDT" AND i."WARPL"=p."WARPL" JOIN "EQUZ" z ON z."MANDT"=i."MANDT" AND z."EQUNR"=i."EQUNR" AND z."DATBI"='99991231' JOIN "ILOA" l ON l."MANDT"=z."MANDT" AND l."ILOAN"=z."ILOAN" LEFT JOIN "EQKT" t ON t."MANDT"=i."MANDT" AND t."EQUNR"=i."EQUNR" AND t."SPRAS"='E' WHERE p."MANDT"='800' AND l."PPSID">'00000000' ORDER BY 1`)) {
    const lock = q(`SELECT "OBJNR" o,"STAT" s,"CHGNR" n,"UDATE" d,"USNAM" u FROM "JCDS" WHERE "MANDT"='800' AND "OBJNR"=? AND "STAT"='I0320' AND "INACT"='' AND "UDATE">='20241201' ORDER BY "CHGNR"`, 'MP' + m.w)[0], skips = q(`SELECT "ABNUM" n,"ZAEHL" z,"FIXDA" d,"FIXDU" u,"NPLDA" p FROM "MHIS" WHERE "MANDT"='800' AND "WARPL"=? AND "FIXDA">'00000000' ORDER BY "ABNUM"`, m.w), kind = lock ? ENDED : SKIPPED, from = lock?.d || skips[0]?.d || m.made;
    const services = q(`SELECT u."AUFNR" a,u."ERDAT" d FROM "AFIH" f JOIN "AUFK" u ON u."MANDT"=f."MANDT" AND u."AUFNR"=f."AUFNR" WHERE f."MANDT"='800' AND f."EQUNR"=? AND u."AUART"='PM02' AND f."WARPL"<>'' ORDER BY 2`, m.e), lapse = lock || skips.length > 1, next = services.find(x => x.d > from), till = lapse ? next?.d || addDays(from, 330) : '99991231', stops = q(`SELECT n."QMNUM" q,h."AUSVN" d,h."AUSBS" b,n."AUFNR" a FROM "QMIH" h JOIN "QMEL" n ON n."MANDT"=h."MANDT" AND n."QMNUM"=h."QMNUM" WHERE h."MANDT"='800' AND h."EQUNR"=? AND h."MSAUS"='X' AND n."QMART"='M2' AND h."AUSVN">=? AND h."AUSVN"<=? ORDER BY 2,1`, m.e, from, till);
    const off = db.count('JEST', { OBJNR: 'IE' + m.e, STAT: 'I0320', INACT: '' }), other = q(`SELECT p."WARPL" w,p."ERSDT" d FROM "MPLA" p JOIN "MPOS" i ON i."MANDT"=p."MANDT" AND i."WARPL"=p."WARPL" WHERE i."MANDT"='800' AND i."EQUNR"=? AND p."WARPL"<>? AND p."LVORM"='' ORDER BY 1`, m.e, m.w)[0];
    if (lapse && stops.length < 3) { R.decoy(kind, 'transactions', m.w, lock ? off ? `The plan of ${m.name} was locked on ${lock.d} because the machine was taken out of use` : `The plan of ${m.name} was locked on ${lock.d}, and plan ${other?.w} took its place on ${other?.d}` : `${skips.length} calls of the plan of ${m.name} were skipped, and the machine ran without trouble until the next service`); continue; } if (stops.length < 3) continue;
    // Production orders that waited for the machine, their products, and what happened to those
    const orders = q(`SELECT DISTINCT k."AUFNR" a,k."GSTRP" d,k."GLTRP" due,k."GLTRI" ended,p."MATNR" m FROM "AFVC" v JOIN "AFKO" k ON k."MANDT"=v."MANDT" AND k."AUFPL"=v."AUFPL" JOIN "AFPO" p ON p."MANDT"=k."MANDT" AND p."AUFNR"=k."AUFNR" WHERE v."MANDT"='800' AND v."ARBID"=? AND k."GSTRP">=? AND k."GSTRP"<=? AND k."GLTRI">k."GLTRP" ORDER BY 2,1`, m.c, from, till).filter(o => stops.some(s => s.d <= o.ended && (s.b || '99991231') >= o.d)), late = [], credits = [], bought = [];
    for (const matnr of new Set(orders.map(o => o.m))) {
      const bills = R.bills(matnr); for (const b of bills.filter(b => b.t === 'M')) { const g = db.one('LIKP', { VBELN: b.l }), o = db.one('VBAK', { VBELN: b.o }); if (!g || !o || o.ERDAT < from || o.ERDAT > till || g.WADAT_IST <= o.VDATU) continue; late.push({ v: b.l, d: g.WADAT_IST });
        for (const f of q(`SELECT DISTINCT "VBELN" v FROM "VBFA" WHERE "MANDT"='800' AND "VBELV"=? AND "VBTYP_N"='K' ORDER BY 1`, b.v)) { const a = db.one('VBAK', { VBELN: f.v }); if (a.AUGRU !== '105') continue; for (const x of q(`SELECT DISTINCT "VBELN" v FROM "VBFA" WHERE "MANDT"='800' AND "VBELV"=? AND "VBTYP_N"='O' ORDER BY 1`, f.v)) { const y = db.one('VBRK', { VBELN: x.v }); if (!y.FKSTO) credits.push({ v: x.v, d: y.FKDAT, net: y.NETWR, o: f.v, od: a.ERDAT }); } } }
      for (const x of q(`SELECT s."MBLNR" b,s."MJAHR" y,s."BUDAT_MKPF" d,s."MENGE" n,s."DMBTR" v,s."EBELN" o,p."NETPR"/p."PEINH" price,k."BEDAT" od FROM "MSEG" s JOIN "EKPO" p ON p."MANDT"=s."MANDT" AND p."EBELN"=s."EBELN" AND p."EBELP"=s."EBELP" JOIN "EKKO" k ON k."MANDT"=s."MANDT" AND k."EBELN"=s."EBELN" WHERE s."MANDT"='800' AND s."MATNR"=? AND s."WERKS"='1010' AND s."BWART"='101' AND s."EBELN"<>'' AND k."BEDAT">=? AND k."BEDAT"<=? ORDER BY 3,1`, matnr, stops[0].d, till)) if (x.price * x.n > x.v) bought.push({ ...x, more: r2(x.price * x.n - x.v) });
    }
    const amount = credits.reduce((a, x) => a + x.net, 0) + bought.reduce((a, x) => a + x.more, 0); if (!orders.length || !amount) continue;
    if (!lapse) { if (!q(`SELECT 1 x FROM "MPOS" i JOIN "JCDS" j ON j."MANDT"=i."MANDT" AND j."OBJNR"='MP'||i."WARPL" WHERE i."MANDT"='800' AND i."EQUNR"=? AND i."WARPL"<>? AND j."STAT"='I0320' LIMIT 1`, m.e, m.w).length) R.decoy(SKIPPED, 'transactions', m.w, `${m.name} broke down ${stops.length} times and deliveries were late, but every service of the plan was done`); continue; }
    const steps = []; for (const s of stops) steps.push([s.d, `QMEL:${s.q}`], s.a && [s.d, `AUFK:${s.a}`]); for (const o of orders) steps.push([o.ended, `AFKO:${o.a}`]); for (const l of late.slice(0, 5)) steps.push([l.d, `LIKP:${l.v}`]); for (const x of credits.slice(0, 5)) steps.push([x.od, `VBAK:${x.o}`], [x.d, `VBRK:${x.v}`], [x.d, R.books('VBRK', x.v)?.step]);
    for (const x of bought.slice(0, 3)) { steps.push([x.od, `EKKO:${x.o}`], [x.d, `MKPF:${x.b}/${x.y}`], [x.d, R.books('MKPF', x.b + x.y)?.step]); for (const b of q(`SELECT DISTINCT k."BELNR" b,k."GJAHR" y,k."BUDAT" d FROM "RSEG" s JOIN "RBKP" k ON k."MANDT"=s."MANDT" AND k."BELNR"=s."BELNR" AND k."GJAHR"=s."GJAHR" WHERE s."MANDT"='800' AND s."EBELN"=?`, x.o)) steps.push([b.d, `RBKP:${b.b}/${b.y}`]); }
    const more = skips.slice(1).map(k => [k.d, `MHIS:${m.w}/${k.n}/${k.z}`]); R.push(kind, 'transactions', m.w, [lock ? `JCDS:${lock.o}/${lock.s}/${lock.n}` : `MHIS:${m.w}/${skips[0].n}/${skips[0].z}`, ...[...more, ...steps].filter(x => x && x[1]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1])], amount,
      `${lock ? `The plan of ${m.name} was locked by ${lock.u} on ${lock.d} while the machine stayed in use` : `${skips.length} calls of the plan of ${m.name} were skipped from ${skips[0].d} on, by ${skips[0].u}`}. It broke down ${stops.length} times from ${stops[0].d} on, ${orders.length} production orders were late. ${[credits.length && `${credits.length} credit memos for late deliveries: ${r2(credits.reduce((a, x) => a + x.net, 0))}`, bought.length && `bought outside for ${r2(bought.reduce((a, x) => a + x.more, 0))} more than the standard price`].filter(Boolean).join(', ')}`, 'ILOA-PPSID, QMIH-MSAUS, AFKO-GLTRI, VBAK-VDATU, LIKP-WADAT_IST');
  }
}

export default {
  needs: ['production', 'maintenance', 'sales', 'office', 'controlling'], kinds: [ENDED, SKIPPED], master, opening, history, derive, tables,
  verify(sys, c, assert) {
    const X = bagOf(sys, 15); if (daysBetween(c.start, sys.now) < 700 || !sys.truth.length) return; const has = (k, w) => sys.truth.some(t => t.kind === k && t.key === w), want = { locked: ENDED, skipped: SKIPPED, gone: ENDED + '_DECOY', new: ENDED + '_DECOY', quiet: SKIPPED + '_DECOY', kept: SKIPPED + '_DECOY' };
    assert.deepEqual(X.stories.filter(s => !has(want[s.way], s.m.warpl)).map(s => `${s.m.name} ${s.way} ${s.day}`), [], 'every lapse is found by its definition, and what looks like it has its explanation'); assert.equal(sys.truth.filter(t => [ENDED, SKIPPED].includes(t.kind)).length, X.stories.filter(s => /locked|skipped/.test(s.way)).length, 'no other machine is found');
  },
};
