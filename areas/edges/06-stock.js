// Row 06, stock and buying: stock below zero, split valuation, supplier quotas. Edge cases: goods used before they arrive, a base unit changed later, returns after the payment that nobody credited, orders beside the quota, the wrong valuation type.
import { addDays, daysBetween, r2, r3 } from '../../core/util.js';
import { put } from '../kit.js';
import { inBuild } from './own.js';
import { openingStock } from './trade.js';
import { buying, material, offer, vendor } from './supply.js';

const HOME = 'DOMESTIC', ABROAD = 'IMPORTED', CATEGORY = 'H', DEPOT = '0000102100', STORES = '0000101600', SHOP = '0000101100', PLANT_SERVICE = '0000101400';

export function customizing(sys) {
  const { db } = sys, it = (t, ...rows) => put(sys, t, ...rows);
  // Split valuation by where the goods come from (category H). Global types and categories, which of them each plant uses, and the type the system proposes for purchase orders
  for (const BWTAR of [HOME, ABROAD]) it('T149D', { BWTAR, KKREF: '0001', BSEXT: '2', BSINT: '0' }); it('T149C', { BWTTY: CATEGORY }); it('T149T', { SPRAS: 'E', BWTTY: CATEGORY, BTBEZ: 'Origin' });
  for (const BWKEY of ['1010', '1020']) { it('T149', { BWKEY, BWTTY: CATEGORY }); for (const BWTAR of [HOME, ABROAD]) { it('T149A', { BWKEY, BWTAR, KKREF: '0001', BSEXT: '2', BSINT: '0' }); it('T149B', { BWKEY, BWTTY: CATEGORY, BWTAR }); } }
  // Operating supplies (HIBE, valuation class 3030) go to the same accounts as spare parts
  for (const { MANDT, ...x } of db.select('T030', { KTOPL: 'RPCA', BKLAS: '3040' })) it('T030', { ...x, BKLAS: '3030' });
}

export function master(sys, c) {
  const X = sys.edges.stock = {}, r = sys.rng.fork('edges/06/master'), near = () => r.int(94, 108) / 100, mat = x => material(sys, c, r, { ...x, price: r2(x.price * near()) }), from = (v, m, f = 1, o) => { offer(sys, c, r, v, m, m.price * f, o); return v; };
  // ---- The depot takes consumables from the shelf before the paper work is done. Only these may go below zero, together with plant and storage location (MARC-XMCNG, T001K-XBKNG, T001L-XBLGO)
  const dealer = [vendor(sys, c, r, { trade: 'Industrial Supplies', ekgrp: '002' }), vendor(sys, c, r, { trade: 'Safety Products', ekgrp: '002', webre: '' })];
  X.below = [['Cleaning rags, bale 10 kg', 640, 10, '6310', 9], ['Cutting disc 125 x 1.6 mm', 38, .06, '6804', 90], ['Leather gloves, pair', 92, .2, '4203', 70], ['Degreaser, can 5 l', 780, 5.2, '3402', 12], ['Marking paint white 1 l', 310, 1.3, '3208', 16], ['Packing cord 6 mm, roll', 145, .8, '5607', 24], ['Hand cleaner, tub 3 kg', 265, 3.2, '3402', 14], ['Thread seal tape 12 mm', 22, .02, '3920', 110]]
    .map(([txt, price, kg, hsn, use], i) => { const m = mat({ txt, mtart: 'HIBE', matkl: '02006', price, kg, hsn, werks: '1020', lgort: '0003', use, marc: { XMCNG: 'X' } }); m.v = from(dealer[i % 2], m); return m; });

  // ---- Bought at home and abroad: each origin has its own price and its own stock value
  X.home = vendor(sys, c, r, { trade: 'Polymers' }); X.abroad = vendor(sys, c, r, { name: 'Ostertal Dichtungstechnik GmbH', land: 'DE', ort: 'Remscheid', pin: '42853', street: 'Lindenstrasse 44', waers: 'EUR', zterm: 'Z045' }); const eur = 92;
  X.split = [['Shaft sleeve PTFE 40 mm', 61, 1.45, 60], ['Diaphragm EPDM 160 mm', 48, 1.6, 80], ['Lip seal FKM 55 x 72 x 8', 36, 1.5, 110]].map(([txt, price, more, use]) => { const m = mat({ txt, price, matkl: '01005', kg: .15, use, types: { [HOME]: 0, [ABROAD]: 0 } }), p = { [HOME]: m.price, [ABROAD]: r2(m.price * more) }; for (const t in p) sys.db.update('MBEW', { MATNR: m.matnr, BWKEY: '1010', BWTAR: t }, { VERPR: p[t] }); m.types = p; from(X.home, m); offer(sys, c, r, X.abroad, m, p[ABROAD] / eur, { days: 35 }); return m; });

  // ---- Several suppliers for one material, each with a quota. Others offer the same parts but have none
  const v = ['Fasteners', 'Forgings', 'Stampings', 'Precision Parts', 'Engineering Stores'].map(trade => vendor(sys, c, r, { trade, zterm: r.pick(['Z030', 'Z045']) })); X.sellers = v;
  X.shared = [['Clamp ring 80 mm', 74, .4, 120], ['Spacer bush 25 x 32 x 20', 19, .05, 500], ['Mounting bracket type C', 128, 1.1, 90], ['Locking plate 3 mm', 23, .12, 400], ['Lifting eye M16 forged', 96, .3, 100], ['Retaining clip 45 mm', 14, .02, 300], ['Hinge pin 10 x 80', 31, .05, 160], ['Cover plate 120 x 60', 58, .4, 80], ['Tie rod M10 x 220', 44, .15, 120], ['Drain plug 1/2 inch', 27, .06, 150], ['Fan cowl clamp', 82, .35, 60], ['Pressed washer 30 mm', 9, .01, 500]].map(([txt, price, kg, use], i) => {
    const m = mat({ txt, price, kg, matkl: '01003', hsn: '7326', use, step: i < 5 ? 1 : 2, marc: { USEQU: '4' } }), l = [v[i % 5], v[(i + 1) % 5], v[(i + 2) % 5], v[(i + 3) % 5]]; m.sellers = l; for (const x of l) from(x, m, near()); return m; });

  // ---- Bought in cans, coils or packets first, and counted in kilos, metres or pieces later
  X.unit = [['Epoxy primer grey', 1860, 20, '3208', 'KG', 20, 11], ['Sealing cord 8 mm', 1240, 6, '4016', 'M', 100, 8], ['Welding electrode 3.15 mm', 720, 5, '8311', 'KG', 5, 26], ['Hose sleeve, bag of 50', 450, .9, '3917', 'EA', 50, 14], ['Cutting fluid, can', 2240, 21, '3403', 'L', 20, 7], ['Copper wire 2.5 mm, coil', 1980, 4, '7408', 'M', 90, 6], ['Grease cartridges, pack of 12', 2160, 5.4, '2710', 'EA', 12, 9], ['Emery cloth, roll', 640, 2.1, '6805', 'M', 25, 12]].map(([txt, price, kg, hsn, to, n, use]) => { const m = mat({ txt, mtart: 'HIBE', matkl: '02006', price, kg, hsn, use, meins: to === 'EA' ? 'SET' : 'EA' }); m.v = from(dealer[0], m); return Object.assign(m, { to, n }); });
  X.fresh = mat({ txt: 'Zinc spray 400 ml', mtart: 'HIBE', matkl: '02006', price: 265, kg: .5, hsn: '3208', use: 40, from: addDays(c.start, -60) }); X.fresh.v = dealer[1];
  X.carton = mat({ txt: 'Welding tip 1.2 mm', mtart: 'HIBE', matkl: '02006', price: 18, kg: .02, hsn: '8515', use: 260, units: [['KAR', 100]] }); X.carton.v = from(dealer[1], X.carton, 97, { meins: 'KAR', umrez: 100 }); // in cartons from the first day

  X.pins = mat({ txt: 'Split pin 4 x 40', mtart: 'HIBE', matkl: '02006', price: 1.6, kg: .004, hsn: '7318', use: 900, units: [['KAR', 500]] }); X.pins.v = from(dealer[0], X.pins, 490, { meins: 'KAR', umrez: 500 });

  // ---- Parts that sometimes go back
  X.castings = [['Bearing cover rough 90 mm', 410, 2.6], ['Pump bracket casting', 690, 4.8], ['Coupling guard pressed', 265, 1.4], ['Stuffing box casting', 830, 5.1], ['Foot plate welded', 340, 3.7]].map(([txt, price, kg]) => { const m = mat({ txt, price, kg, matkl: '01003', hsn: '7325' }); m.v = from(v[r.int(0, 4)], m); return m; });
}

export function opening(sys, c) {
  const X = sys.edges.stock, some = (l, f) => l.map(m => ({ matnr: m.matnr, werks: m.werks, lgort: m.lgort, menge: Math.ceil(m.use * f) }));
  openingStock(sys, c, [...some(X.below, 1.3), ...some(X.shared, 1.5), ...some(X.unit, 1.6), ...some([X.carton, X.pins], 1.4), ...X.split.flatMap(m => Object.keys(m.types).map((t, i) => ({ matnr: m.matnr, werks: '1010', lgort: '0001', menge: Math.ceil(m.use * (i ? .6 : 1)), charg: t })))], 'Stock small parts');
}

export function history(h) {
  const { sys, c, rng: r, U, last } = h, X = sys.edges.stock, { db } = sys, B = buying(h, r), { at, ok } = B, day = n => addDays(c.start, n), days = daysBetween(c.start, c.end), months = Math.floor(days / 30.4), by = U.by, share = (list, f) => list.map(f);

  // ---- Consumables at the depot. Once a month they are bought, every week or two somebody takes some. Now and then more is taken than the books have, because the delivery stands there and is not booked yet.
  const slots = r.shuffle(X.below.flatMap((_, i) => Array.from({ length: months - 4 }, (_, k) => [i, k + 1]))), plan = new Map(), taken = new Set(), book = (kind, n) => { while (n && slots.length) { const [i, k] = slots.pop(); if ([k - 2, k - 1, k, k + 1, k + 2].some(z => taken.has(i + '/' + z)) || (['late', 'long'].includes(kind) && k > months - 7)) continue; taken.add(i + '/' + k); plan.set(i + '/' + k, kind); n--; } };
  { const i = r.int(0, X.below.length - 1); plan.set(`${i}/${months - 3}`, 'never'); taken.add(`${i}/${months - 3}`); } // one delivery is still not booked at the end
  book('late', r.int(5, 7)); book('long', 3); book('early', r.int(3, 4)); book('back', r.int(2, 3));
  X.below.forEach((m, i) => { m.busy = false; for (let k = 0; k < months; k++) {
    const kind = plan.get(i + '/' + k), d = day(Math.round(k * 30.4) + 2 + i * 3);
    at(d, e => {
      if (m.busy) return; // the last delivery is still not booked
      const want = Math.max(1, Math.round(Math.max(m.use * 1.1, m.use * 2.1 - Math.max(0, B.stock(m))) * r.int(90, 112) / 100)), netpr = r2(m.price * (1 + k * .004) * r.int(98, 105) / 100), later = kind === 'never' ? 999 : kind === 'late' ? r.int(34, 75) : kind === 'long' ? r.int(13, 20) : r.int(2, 5);
      B.order(e, m.v, [{ m, menge: want, netpr: m.v.webre ? undefined : netpr }], (f, o) => {
        const come = addDays(e.date, r.int(6, 9)), receive = (g, more) => { if (B.receive(g, o, more)) at(addDays(g.date, r.int(2, 7)), x => B.bill(x, o)); m.busy = false; };
        if (!kind) return at(come, g => receive(g)); m.busy = true;
        at(come, g => { const have = B.stock(m), n = Math.max(0, Math.floor(have)) + Math.max(1, Math.round(want * r.int(15, 45) / 100)); if (have < 0 || !B.use(g, m, n, DEPOT)) return at(addDays(g.date, 1), x => receive(x)); // the goods are on the shelf, but not in the books
          if (kind === 'back') return at(addDays(g.date, 1), x => receive(x, x.date.slice(0, 6) === g.date.slice(0, 6) ? { budat: g.date, text: 'Delivered ' + g.date.slice(6) + '.' + g.date.slice(4, 6) } : {}));
          at(addDays(g.date, later), x => receive(x)); }, 10, 15);
      }, 7);
    });
    for (const w of [4, 12, 19, 26]) at(addDays(d, w), e => { const have = B.stock(m); if (!m.busy && have > 1) B.use(e, m, Math.min(have, Math.max(1, m.use / 4 * r.int(75, 120) / 100)), r.chance(.8) ? DEPOT : PLANT_SERVICE); });
  } });

  // ---- Split valuation: an order names the type, and the goods lie apart by type
  const wrong = new Set(), chances = []; for (let k = 2; k < months - 2; k++) X.split.forEach((m, i) => { if ((k + i) % 2 === 0) chances.push(k * 10 + i); }); for (const x of r.shuffle(chances).slice(0, r.int(6, 8))) wrong.add(x); const undone = r.shuffle(chances.filter(x => !wrong.has(x) && x < (months - 5) * 10)).slice(0, 3);
  X.split.forEach((m, i) => { const have = t => db.one('MCHB', { MATNR: m.matnr, WERKS: '1010', LGORT: '0001', CHARG: t })?.CLABS || 0;
    for (let k = 0; k < months; k++) {
      const d = day(Math.round(k * 30.4) + 5 + i * 4), abroad = (k + i) % 4 === 0 && k > 0, slot = k * 10 + i;
      if ((k + i) % 2 === 0) at(d, e => {
        const v = abroad ? X.abroad : X.home, right = abroad ? ABROAD : HOME, bad = wrong.has(slot), t = bad ? (abroad ? HOME : ABROAD) : right, menge = Math.round(m.use * (abroad ? 1.5 : 1.6) * r.int(90, 110) / 100), go = (e, t) => B.whole(e, v, [{ m, menge, bwtar: t }], abroad ? r.int(26, 38) : r.int(6, 11));
        if (!undone.includes(slot)) return go(e, t); // the wrong type is noticed in time: the item is deleted and ordered again
        B.order(e, v, [{ m, menge, bwtar: abroad ? HOME : ABROAD }], (f, o) => at(addDays(f.date, 1), g => ok(g, 'ME22N', U.buyers[+v.lifnr % U.buyers.length], { ebeln: o.ebeln, items: [{ ebelp: '00010', loekz: 'L' }] }) && go(g, right)));
      });
      for (const w of [6, 14, 21, 28]) at(addDays(d, w), e => { const a = have(HOME), b = have(ABROAD), t = r.chance(.75) === a > 0 ? HOME : ABROAD, n = Math.min(t === HOME ? a : b, Math.max(1, m.use / 4 * r.int(80, 120) / 100)); if (n >= 1) B.use(e, m, n, SHOP, { charg: t }); });
    } });

  // ---- Quotas. The need of the month goes to the supplier whose turn it is. Some buyers order where they always did.
  const L = r.shuffle(X.shared), again = L.splice(0, 3), starts = L.splice(0, 1)[0], ends = L.slice(0, r.int(6, 7)), early = r.int(5, 8), beside = new Map(), own = (m, a, b) => { const l = beside.get(m) || beside.set(m, new Set()).get(m), k = r.int(a, b); l.add(m.step > 1 ? k - k % 2 : k); }; L.push(...again, starts);
  for (const m of r.shuffle(L).slice(0, r.int(7, 9))) own(m, m === starts ? early + 3 : 4, ends.includes(m) ? 5 : months - 3); for (const m of r.shuffle(ends).slice(0, 2)) own(m, 21, months - 2); // after the quota has ended anybody may deliver
  if (inBuild('logistics')) for (const m of L) { // the buyers who keep the quotas (MEQ1) come with that area
    const [a, b, d, other] = m.sellers, quotas = [[a, 50], [b, 30], [d, 20]], make = (e, items, vdatu, bdatu) => ok(e, 'MEQ1', r.pick(by.sourcing || U.buyers), { matnr: m.matnr, werks: '1010', vdatu, bdatu, items: items.map(([v, quote]) => ({ lifnr: v.lifnr, quote })) }), stop = ends.includes(m) ? day(r.int(240, 580)) : again.includes(m) ? day(r.int(300, 460)) : '99991231';
    if (m === starts) at(day(early * 30), e => make(e, quotas, addDays(e.date, 1))); else at(day(1), e => make(e, r.chance(.5) ? quotas : quotas.slice(0, 2), e.date, stop)); if (again.includes(m)) at(addDays(stop, -8), e => make(e, [[a, 40], [d, 60]], addDays(stop, 1)));
    for (let k = 0; k < months; k += m.step) { const on = day(Math.round(k * 30.4) + 4 + X.shared.indexOf(m) * 5 % 29);
      at(on, e => { const menge = Math.max(10, Math.round(m.use * m.step * r.int(85, 115) / 1000) * 10), side = beside.get(m)?.has(k) || (m === starts && k === 2), user = db.one('MARC', { MATNR: m.matnr, WERKS: '1010' }) && U.planners[+m.matnr % U.planners.length];
        if (side) return B.whole(e, other, [{ m, menge }]);
        const pr = ok(e, 'ME51N', user, { items: [{ matnr: m.matnr, werks: '1010', menge, lgort: '0001', ekgrp: '001', lfdat: addDays(e.date, 12) }] }); if (!pr) return;
        const go = f => { const x = db.one('EBAN', { BANFN: pr.banfn, BNFPO: '00010' }); if (x.FRGRL) return h.approved(f, pr.banfn, go); const v = m.sellers.find(v => v.lifnr === x.FLIEF) || a; B.whole(f, v, [{ m, menge, banfn: pr.banfn, bnfpo: 10, eindt: x.LFDAT }]); }; at(addDays(e.date, 1), f => go(f)); });
      for (const w of m.step > 1 ? [5, 12, 20, 27, 35, 44, 52] : [5, 12, 20, 27]) at(addDays(on, w), e => { const have = B.stock(m); if (have > 0) B.use(e, m, Math.min(have, m.use / 4 * r.int(80, 118) / 100), r.pick([SHOP, SHOP, '0000101200'])); }); }
  }

  // ---- The base unit changes. The stock is used up first, because SAP asks for that. The supplier still sells the same can, so his price stays and only the conversion is new.
  const change = r.shuffle(X.unit), keep = change.length - r.int(6, 7); change.forEach((m, i) => {
    const when = i < keep ? null : day(r.int(230, 560)), rounds = Math.floor(days / 45); m.now = 1;
    for (let k = 0; k < rounds; k++) { const d = day(k * 45 + 8 + i * 3); if (when && d > addDays(when, -40) && d <= addDays(when, 6)) continue;
      at(d, e => { if (m.hold) return; B.whole(e, m.v, [{ m, menge: Math.max(2, Math.round(m.use * 1.45 * r.int(90, 110) / 100)) }], undefined, undefined, 26); });
      for (const w of [6, 13, 20, 27, 34, 41]) at(addDays(d, w), e => { const have = B.stock(m); if (!m.hold && have > 0) B.use(e, m, Math.min(have, m.use / 4 * m.now * r.int(80, 118) / 100), r.pick([PLANT_SERVICE, '0000101300'])); }); }
    if (!when) return; at(addDays(when, -1), e => { m.hold = true; const have = B.stock(m); if (have > 0) B.use(e, m, have, PLANT_SERVICE); }, 15, 16);
    const turn = (e, tries) => { const left = B.stock(m); if (left > 0) B.use({ date: e.date, time: '09' + e.time.slice(2) }, m, left, PLANT_SERVICE); const x = h.run(e, 'MM02', U.masterData[0], { matnr: m.matnr, meins: m.to, umrez: m.n, umren: 1 }); if (!x.ok) { if (tries) at(addDays(e.date, 7), f => turn(f, tries - 1)); return; }
      m.meins = m.to; m.now = m.n; m.hold = false; const old = db.one('MBEW', { MATNR: m.matnr, BWKEY: '1010', BWTAR: '' }).VERPR, f = { date: e.date, time: '17' + e.time.slice(2) }; h.run(f, 'MR21', by.stock?.[0] || U.masterData[0], { werks: '1010', date: e.date, text: 'New base unit', items: [{ matnr: m.matnr, price: Math.max(.01, r2(old / m.n)) }] }); h.run({ ...f, time: '18' + e.time.slice(2) }, 'ME12', U.buyers[0], { lifnr: m.v.lifnr, matnr: m.matnr, ekorg: '1000', werks: '1010', lmein: m.to, umrez: m.n, umren: 1 }); };
    at(when, e => turn(e, 5), 10, 15);
  });
  // Changed before anything was posted. And one that is ordered in cartons and counted in pieces from the start
  at(day(r.int(20, 60)), e => { const m = X.fresh; if (!ok(e, 'MM02', U.masterData[0], { matnr: m.matnr, meins: 'SET', umrez: 1, umren: 1 })) return; m.meins = 'SET'; });
  for (let k = 3; k < months; k += 2) at(day(Math.round(k * 30.4)), e => { const m = X.fresh, v = m.v; if (m.meins === 'SET') B.whole(e, v, [{ m, menge: m.use * 2, netpr: m.price }], 7, f => { for (const w of [2, 12, 25, 40]) at(addDays(f.date, w), g => B.use(g, m, Math.min(B.stock(m), m.use / 2), PLANT_SERVICE)); }); });
  for (const m of [X.carton, X.pins]) for (let k = 0; k < months; k++) { const d = day(Math.round(k * 30.4) + (m === X.pins ? 17 : 9)); at(d, e => B.whole(e, m.v, [{ m, menge: r.int(2, 3) }])); for (const w of [8, 17, 26]) at(addDays(d, w), e => B.use(e, m, Math.min(B.stock(m), m.use / 3 * r.int(80, 115) / 100), SHOP)); }

  // ---- Bad parts go back after the bill was paid. Some suppliers send a credit memo or new parts, from others nobody has asked for it.
  const ways = [...Array(r.int(7, 9)).fill('none'), ...Array(r.int(2, 3)).fill('credit'), ...Array(2).fill('again'), ...Array(2).fill('')]; r.shuffle(ways).forEach((way, i) => at(day(12 + Math.round(i * (days - 170) / ways.length) + r.int(0, 20)), e => { const m = X.castings[i % 5], menge = r.int(3, 9) * 10;
    B.order(e, m.v, [{ m, menge }], (f, o) => at(addDays(e.date, r.int(7, 12)), g => { const got = B.receive(g, o); if (!got) return; at(addDays(g.date, r.int(2, 6)), x => { const inv = B.bill(x, o); if (!inv) return; for (const w of [9, 70, 100]) at(addDays(x.date, w), y => B.use(y, m, Math.min(Math.max(0, B.stock(m) - menge * .4), menge * .3), '0000101200'));
      if (way) B.paid(x, o, inv, y => at(addDays(y.date, r.int(3, 16)), z => { const n = Math.min(B.stock(m), Math.max(2, Math.round(menge * r.int(8, 30) / 100))); if (n < 1 || !B.back(z, o, n)) return; if (way === 'credit') at(addDays(z.date, r.int(6, 18)), w => B.bill(w, o, got, { credit: true, menge: n })); if (way === 'again') at(addDays(z.date, r.int(6, 15)), w => B.receive(w, o, { menge: n })); })); }); })); }));
}

// ---------- The answer key. Each kind is found by its definition, over all documents ----------
export function derive(sys) {
  const { db } = sys, end = sys.now, M = db.mandt, q = (s, ...a) => db.query(s, ...a), add = (kind, key, objects, fact, expected, sub = 'transactions', note) => sys.truth.push({ kind, sub, key, objects, fact, expected, ...(note && { note }) }), few = (l, n) => l.slice(0, n);
  // Stock below zero, by posting date and in the order of entry
  for (const m of q(`SELECT d."MATNR" m,d."WERKS" w,d."LGORT" l FROM "MARC" c JOIN "MARD" d ON d."MANDT"=c."MANDT" AND d."MATNR"=c."MATNR" AND d."WERKS"=c."WERKS" WHERE c."MANDT"=? AND c."XMCNG"='X' ORDER BY 1,2,3`, M)) {
    const moves = q(`SELECT "BUDAT_MKPF" d,"CPUDT_MKPF"||"CPUTM_MKPF" t,"MBLNR"||'/'||"MJAHR" n,CASE "SHKZG" WHEN 'S' THEN "MENGE" ELSE -"MENGE" END v FROM "MSEG" WHERE "MANDT"=? AND "MATNR"=? AND "WERKS"=? AND "LGORT"=? AND "INSMK"='' AND "SOBKZ"='' ORDER BY "CPUDT_MKPF","CPUTM_MKPF","MBLNR","ZEILE"`, M, m.m, m.w, m.l), place = `${m.m}/${m.w}/${m.l}`, daily = Map.groupBy(moves, x => x.d); let sum = 0, open = null, below = new Set();
    const close = (d, ended) => { const n = daysBetween(open.d, d), key = `${place}/${open.d}`, fact = `Stock ${open.low} on ${open.d}, ${ended ? `above zero again ${n} days later` : 'and still below zero at the end'}`; if (n > 30) add('STOCK_NEGATIVE_OLD', key, [m.m, open.n], fact, 'find the receipt that was not booked'); else if (ended) { add('ISSUE_BEFORE_RECEIPT', key, [m.m, open.n], fact, 'book receipts before issues'); if (n > 10) add('STOCK_NEGATIVE_OLD_DECOY', key, [m.m], `Below zero for ${n} days only`, 'nothing'); } open = null; };
    for (const d of [...daily.keys()].sort()) { sum = r3(sum + daily.get(d).reduce((s, x) => s + x.v, 0)); if (sum < 0) { below.add(d); if (!open) open = { d, low: sum, n: daily.get(d).findLast(x => x.v < 0)?.n }; else open.low = Math.min(open.low, sum); } else if (open) close(d, true); } if (open) close(end, false);
    let now = 0, was = 0; const late = []; for (const x of moves) { was = now; now = r3(now + x.v); if (now < 0 && was >= 0) late.push(x); } for (const x of late) if (!below.has(x.d)) add('ISSUE_BEFORE_RECEIPT_DECOY', `${place}/${x.d}`, [m.m, x.n], 'The receipt was typed in later, but with the posting date of the day the goods came', 'nothing');
  }
  // Another base unit
  const changed = q(`SELECT p."OBJECTID" m,h."UDATE" d,h."UTIME" t,h."USERNAME" u,p."VALUE_OLD" a,p."VALUE_NEW" b FROM "CDPOS" p JOIN "CDHDR" h ON h."MANDANT"=p."MANDANT" AND h."OBJECTCLAS"=p."OBJECTCLAS" AND h."OBJECTID"=p."OBJECTID" AND h."CHANGENR"=p."CHANGENR" WHERE p."MANDANT"=? AND p."OBJECTCLAS"='MATERIAL' AND p."TABNAME"='MARA' AND p."FNAME"='MEINS' ORDER BY 1`, M);
  for (const x of changed) { const n = q(`SELECT COUNT(*) n FROM "MSEG" s JOIN "MARA" a ON a."MANDT"=s."MANDT" AND a."MATNR"=s."MATNR" WHERE s."MANDT"=? AND s."MATNR"=? AND s."MEINS"<>a."MEINS"`, M, x.m)[0].n; if (n) add('UNIT_CHANGED_LATER', x.m, [x.m], `Base unit changed from ${x.a} to ${x.b} on ${x.d} by ${x.u}. ${n} older document lines are in ${x.a}`, { from: x.a, to: x.b, lines: n }, 'master', 'Quantities of MSEG and EKPO can be added up only after a conversion (MARM)'); else add('UNIT_CHANGED_LATER_DECOY', x.m, [x.m], 'Changed before the first document', 'nothing', 'master'); }
  for (const x of few(q(`SELECT DISTINCT p."MATNR" m,p."MEINS" a,p."LMEIN" b FROM "EKPO" p JOIN "MARA" a ON a."MANDT"=p."MANDT" AND a."MATNR"=p."MATNR" AND a."MTART"='HIBE' WHERE p."MANDT"=? AND p."MEINS"<>p."LMEIN" AND p."LMEIN"=a."MEINS" ORDER BY 1`, M).filter(x => !changed.some(y => y.m === x.m)), 2)) add('UNIT_CHANGED_LATER_DECOY', x.m, [x.m], `Ordered in ${x.a} and kept in ${x.b} from the start`, 'nothing', 'master');
  // Goods that went back after the payment
  const paid = new Map(); for (const x of q(`WITH e AS MATERIALIZED (SELECT DISTINCT e."EBELN"||'/'||e."EBELP" k,e."BELNR"||e."GJAHR" a FROM "EKBE" z JOIN "EKBE" e ON e."MANDT"=z."MANDT" AND e."EBELN"=z."EBELN" AND e."EBELP"=z."EBELP" AND e."VGABE"='2' AND e."SHKZG"='S' WHERE z."MANDT"=?1 AND z."VGABE"='1' AND z."BWART"='122'),
    f AS MATERIALIZED (SELECT "BUKRS" u,"BELNR" n,"GJAHR" j,"AWKEY" a FROM "BKPF" WHERE "MANDT"=?1 AND "AWTYP"='RMRP' AND "AWKEY" IN (SELECT a FROM e))
    SELECT DISTINCT e.k k,b."BELNR" n,b."AUGDT" d,b."AUGBL" z FROM e JOIN f ON f.a=e.a JOIN "BSAK" b ON b."MANDT"=?1 AND b."BUKRS"=f.u AND b."BELNR"=f.n AND b."GJAHR"=f.j AND b."BLART"='RE' ORDER BY 1`, M)) if (!paid.has(x.k) || paid.get(x.k).d > x.d) paid.set(x.k, x);
  for (const x of q(`SELECT e."EBELN"||'/'||e."EBELP" k,MAX(CASE WHEN e."BWART"='122' THEN e."BUDAT" END) d,SUM(CASE WHEN e."BWART"='122' THEN e."MENGE" ELSE 0 END) back,SUM(CASE WHEN e."VGABE"='1' THEN CASE e."SHKZG" WHEN 'S' THEN e."MENGE" ELSE -e."MENGE" END ELSE 0 END) got,SUM(CASE WHEN e."VGABE"='2' THEN CASE e."SHKZG" WHEN 'S' THEN e."MENGE" ELSE -e."MENGE" END ELSE 0 END) billed FROM "EKBE" e WHERE e."MANDT"=? AND e."VGABE" IN ('1','2') AND EXISTS (SELECT 1 FROM "EKBE" z WHERE z."MANDT"=e."MANDT" AND z."EBELN"=e."EBELN" AND z."EBELP"=e."EBELP" AND z."VGABE"='1' AND z."BWART"='122') GROUP BY 1 ORDER BY 1`, M)) {
    const p = paid.get(x.k); if (!p || p.d > x.d) continue; const n = r3(x.billed - x.got); if (n > 0) add('VENDOR_RETURN_NO_CREDIT', x.k, [x.k.slice(0, 10), p.n], `Paid on ${p.d}, ${x.back} went back on ${x.d}. ${n} are paid and neither credited nor delivered again`, { quantity: n }, 'transactions', 'EKBE: invoiced more than received'); else add('VENDOR_RETURN_NO_CREDIT_DECOY', x.k, [x.k.slice(0, 10)], x.got > x.billed ? 'More received than billed' : 'A credit memo or new goods came', 'nothing');
  }
  // Quotas
  const orders = q(`SELECT p."EBELN"||'/'||p."EBELP" k,p."MATNR" m,p."WERKS" w,o."LIFNR" v,o."BEDAT" b,(SELECT MIN("EINDT") FROM "EKET" t WHERE t."MANDT"=p."MANDT" AND t."EBELN"=p."EBELN" AND t."EBELP"=p."EBELP") d FROM "MARC" c JOIN "EKPO" p ON p."MANDT"=c."MANDT" AND p."MATNR"=c."MATNR" AND p."WERKS"=c."WERKS" AND p."LOEKZ"='' JOIN "EKKO" o ON o."MANDT"=p."MANDT" AND o."EBELN"=p."EBELN" AND o."BSTYP"='F' WHERE c."MANDT"=? AND c."USEQU"<>'' ORDER BY 1`, M), quotas = Map.groupBy(db.select('EQUK', {}, { order: 'MATNR, WERKS, BDATU' }), k => k.MATNR + k.WERKS), odd = [];
  for (const o of orders) { const all = quotas.get(o.m + o.w) || [], k = all.find(k => k.VDATU <= o.d && k.BDATU >= o.d), inIt = x => db.count('EQUP', { QUNUM: x.QUNUM, LIFNR: o.v }); if (k && !inIt(k)) add('QUOTA_IGNORED', o.k, [o.k.slice(0, 10), o.m, o.v], `Vendor ${o.v} has no quota in arrangement ${k.QUNUM}, which was valid on ${o.d}`, 'order from the suppliers with a quota'); else if (!k && all.length && !all.some(inIt)) odd.push(o); }
  for (const o of few(odd, 3)) add('QUOTA_IGNORED_DECOY', o.k, [o.k.slice(0, 10), o.m], 'No quota arrangement was valid on that day', 'nothing');
  for (const [k, all] of quotas) { const m = k.slice(0, 18), w = k.slice(18), l = all.at(-1); if (!db.one('MARC', { MATNR: m, WERKS: w }).USEQU) continue; const n = orders.filter(o => o.m === m && o.w === w && o.d > l.BDATU).length; if (l.BDATU < end && n) add('QUOTA_ENDED', `${m}/${w}`, [m, l.QUNUM], `The last quota arrangement ended on ${l.BDATU}, ${n} orders came after it`, 'renew the quota or take the quota usage out of the material', 'master'); else if (all.length > 1 && l.BDATU >= end) add('QUOTA_ENDED_DECOY', `${m}/${w}`, [m, l.QUNUM], `Arrangement ${all[0].QUNUM} ended, ${l.QUNUM} followed`, 'nothing', 'master'); }
  // Valuation types
  for (const x of q(`SELECT p."EBELN"||'/'||p."EBELP" k,p."MATNR" m,p."BWTAR" t,a."LAND1" l,p."LOEKZ" z,p."BUKRS" b FROM "EKPO" p JOIN "EKKO" o ON o."MANDT"=p."MANDT" AND o."EBELN"=p."EBELN" JOIN "LFA1" a ON a."MANDT"=o."MANDT" AND a."LIFNR"=o."LIFNR" WHERE p."MANDT"=? AND p."BWTAR"<>'' ORDER BY 1`, M)) if ((x.l === 'IN') !== (x.t === HOME)) add(x.z ? 'VALTYPE_WRONG_DECOY' : 'VALTYPE_WRONG', x.k, [x.k.slice(0, 10), x.m], `Vendor in ${x.l}, valuation type ${x.t}`, x.z ? 'nothing, the item was deleted' : 'move the stock to the right type (movement 309)');
}

const num = (db, s, ...a) => db.query(s, ...a)[0].n;
// The types of a split material add up to its sum row, the quantity of a type is its batch stock, and quotas have what was ordered with them
export function reconcile(db) {
  const out = [], bad = (check, l) => { for (const x of l) if (Math.abs(x.a - x.b) > .005) out.push({ check, key: x.k, expected: r3(x.a), actual: r3(x.b) }); };
  for (const f of ['LBKUM', 'SALK3']) bad('SPLIT_SUM_' + f, db.query(`SELECT s."MATNR"||'/'||s."BWKEY" k,(SELECT SUM(t."${f}") FROM "MBEW" t WHERE t."MANDT"=s."MANDT" AND t."MATNR"=s."MATNR" AND t."BWKEY"=s."BWKEY" AND t."BWTAR"<>'') a,s."${f}" b FROM "MBEW" s WHERE s."BWTTY"<>'' AND s."BWTAR"=''`));
  bad('SPLIT_TYPE_VS_BATCH', db.query(`SELECT s."MATNR"||'/'||s."BWKEY"||'/'||s."BWTAR" k,s."LBKUM" a,COALESCE((SELECT SUM(t."CLABS"+t."CINSM"+t."CSPEM") FROM "MCHB" t WHERE t."MANDT"=s."MANDT" AND t."MATNR"=s."MATNR" AND t."WERKS"=s."BWKEY" AND t."CHARG"=s."BWTAR"),0) b FROM "MBEW" s WHERE s."BWTTY"<>'' AND s."BWTAR"<>''`));
  bad('QUOTA_ALLOCATED', db.query(`SELECT i."QUNUM"||'/'||i."QUPOS" k,i."QUMNG" b,COALESCE((SELECT SUM(t."MENGE"*p."UMREZ"/p."UMREN") FROM "EKPO" p JOIN "EKET" t ON t."MANDT"=p."MANDT" AND t."EBELN"=p."EBELN" AND t."EBELP"=p."EBELP" WHERE p."MANDT"=k."MANDT" AND p."MATNR"=k."MATNR" AND p."LOEKZ"='' AND t."QUNUM"=i."QUNUM" AND t."QUPOS"=i."QUPOS"),0)+COALESCE((SELECT SUM(b."MENGE"-b."BSMNG") FROM "EBAN" b WHERE b."MANDT"=k."MANDT" AND b."MATNR"=k."MATNR" AND b."LOEKZ"='' AND b."QUNUM"=i."QUNUM" AND b."QUPOS"=i."QUPOS" AND b."MENGE">b."BSMNG"),0) a FROM "EQUP" i JOIN "EQUK" k ON k."MANDT"=i."MANDT" AND k."QUNUM"=i."QUNUM"`));
  return out;
}

export default {
  customizing, master, opening, history, derive, reconcile,
  verify(sys, c, assert) {
    const { db } = sys, X = sys.edges.stock, own = x => x.map(m => `'${m.matnr}'`).join();
    assert.deepEqual(db.query(`SELECT d."MATNR" FROM "MARD" d JOIN "MARC" m ON m."MANDT"=d."MANDT" AND m."MATNR"=d."MATNR" AND m."WERKS"=d."WERKS" JOIN "T001L" l ON l."MANDT"=d."MANDT" AND l."WERKS"=d."WERKS" AND l."LGORT"=d."LGORT" WHERE d."LABST"<0 AND (m."XMCNG"='' OR l."XBLGO"='')`), [], 'below zero only where all three settings allow it');
    assert.equal(num(db, `SELECT COUNT(*) n FROM "MSEG" s JOIN "MARC" m ON m."MANDT"=s."MANDT" AND m."MATNR"=s."MATNR" AND m."WERKS"=s."WERKS" WHERE m."BWTTY"<>'' AND s."BWTAR"=''`), 0, 'every movement of a split material has its valuation type'); assert.ok(num(db, `SELECT MAX("SALK3") n FROM "MBEW" WHERE "BWTTY"<>''`) < 50000, 'split materials are small');
    assert.equal(num(db, `SELECT COUNT(*) n FROM "MSEG" WHERE "MATNR" IN (${own(X.below)}) AND "BWART"='101' AND "LBKUM"<0`) > 0 || sys.now < addDays(c.start, 700), true, 'receipts fill the hole');
  },
  tables: 'T149 T149A T149B T149C T149D T149T T030 MCH1 MCHA MCHB EQUK EQUP MARM'.split(' '),
  covers: {
    build: {
      'Stock below zero': db => num(db, `SELECT COUNT(*) n FROM "MSEG" WHERE "BWART"='101' AND "LBKUM"<0`),
      'Split valuation': db => num(db, `SELECT COUNT(*) n FROM "MSEG" WHERE "BWTAR"<>''`),
      'Supplier quotas': db => num(db, `SELECT COUNT(*) n FROM "EKET" WHERE "QUNUM"<>''`),
    },
    edges: { 'Goods used before they arrive': ['ISSUE_BEFORE_RECEIPT', 'STOCK_NEGATIVE_OLD'], 'Unit changed later': ['UNIT_CHANGED_LATER'], 'Return after payment': ['VENDOR_RETURN_NO_CREDIT'], 'Supplier quotas': ['QUOTA_IGNORED', 'QUOTA_ENDED'], 'Split valuation': ['VALTYPE_WRONG'] },
  },
};
