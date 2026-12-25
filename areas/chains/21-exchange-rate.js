/* Topic 21: a wrong exchange rate. Imports are received at it, so the stock value and the moving price are wrong, the bill or the payment brings an exchange difference, and what is sold afterwards shows a wrong margin.
   RATE_WRONG_BOOKED: a rate typed wrong in the rate table (OB08) counted for some days. The table is put right later, the documents aren't.
   RATE_FIXED_WRONG: a wrong rate typed into the header of a purchase order and fixed there. */
import { tableLog } from '../../modules/fi.js';
import { GD, rateOn } from '../edges/fin-kit.js';
import { buying, offer } from '../edges/supply.js';
import { closing, customer, material, openingStock, sale } from '../edges/trade.js';
import { addDays, at, bag, books, chain, cleared, clock, daysBetween, firmName, many, midweek, must, nothingBad, pad, plus, purchase, r2, rates, soldBills, soon, sorts, spread, sums, supplier } from './b-kit.js';

const NR = '21', WRONG = 'RATE_WRONG_BOOKED', FIXED = 'RATE_FIXED_WRONG';
// Firms abroad. The names are made up
const FIRMS = [{ name: 'Harlan Creek Pump Parts Inc', land: 'US', ort: 'Dayton', pin: '45402', street: '218 Mill Race Drive', waers: 'USD' }, { name: 'Tarrant Flow Components LLC', land: 'US', ort: 'Tulsa', pin: '74103', street: '77 Depot Avenue', waers: 'USD' }, { name: 'Hellwege Antriebstechnik GmbH', land: 'DE', ort: 'Minden', pin: '32423', street: 'Hafenweg 9', waers: 'EUR' },
  { name: 'Brakelmann Armaturen GmbH', land: 'DE', ort: 'Soest', pin: '59494', street: 'Am Walzwerk 21', waers: 'EUR' }, { name: 'Pendlebury Seals Ltd', land: 'GB', ort: 'Rochdale', pin: 'OL16 1AB', street: '4 Canal Wharf', waers: 'GBP' }];
const GOODS = [['Mechanical seal cartridge 45 mm', 5400, .8], ['Magnetic coupling DN 32', 7900, 2.1], ['Dosing pump head PVDF', 6300, 1.4], ['Pressure transmitter 0-16 bar', 4700, .4], ['Flow switch 1 inch', 3900, .5], ['Solenoid valve 24 V DN 20', 3300, .9], ['Vibration sensor M8', 5800, .2], ['Frequency drive 1.5 kW', 11800, 1.9], ['Diaphragm pump insert DN 25', 8600, 2.6], ['Safety relief valve DN 15', 2900, .7], ['Bearing isolator 55 mm', 4100, .5], ['Level probe 2 m', 7200, 1.2]];
// How the typing went wrong: what was typed instead of the right rate
const SLIPS = { digit: u => u + 10, less: u => u - 10, other: (u, o) => o, point: u => u / 10, swap: u => { const v = +(String(Math.floor(u)).split('').reverse().join('') + (u % 1).toFixed(3).slice(1)); return Math.abs(v / u - 1) > .07 && v < 2 * u ? v : u + 10; } };

export function OB08(ctx, p) {
  const { db } = ctx, k = { KURST: p.kurst || 'M', FCURR: p.fcurr, TCURR: p.tcurr || 'INR', GDATU: GD(p.date || ctx.date) }, old = db.one('TCURR', k), last = db.select('TCURR', { KURST: k.KURST, FCURR: k.FCURR, TCURR: k.TCURR }, { order: 'GDATU', limit: 1 })[0];
  if (old) db.update('TCURR', k, { UKURS: p.ukurs }); else db.insert('TCURR', { ...k, UKURS: p.ukurs, FFACT: last?.FFACT || 1, TFACT: last?.TFACT || 1 }); tableLog(ctx, 'TCURR', [k], old ? 'U' : 'I'); return k;
}

function master(sys, c) {
  const X = bag(sys, NR), r = sys.rng.fork('chains/21/master'), goods = r.shuffle(GOODS), n = many(sys, '21/rate', 3, 7);
  X.firms = FIRMS.map((f, i) => supplier(sys, c, r, { ...f, zterm: ['Z030', 'Z045', 'Z030', 'Z060', 'Z030'][i], ekgrp: '004' }));
  X.goods = goods.map(([txt, price, kg]) => ({ ...material(sys, c, r, { txt, price: Math.round(price * r.int(94, 106) / 100), sale: Math.round(price * r.int(134, 148) / 100), kg, hsn: '84139190' }), werks: '1010', lgort: '0002', meins: 'EA' }));
  X.buyers = ['Pump Service', 'Process Equipment', 'Engineering Sales'].map(t => customer(sys, c, r, { name: firmName(sys, r, t), limit: 24000000, zterm: r.pick(['Z030', 'Z045']) }));
  // The wrong days: whose currency, what happened at the keyboard, days until somebody saw it, and whether the wrong line was typed over or a new one came after it
  const plans = r.shuffle([['EUR', 'other'], ['GBP', 'point'], ['USD', 'digit'], ['GBP', 'digit'], ['EUR', 'less'], ['USD', 'less'], ['EUR', 'digit'], ['USD', 'swap'], ['EUR', 'point']]).slice(0, n); let g = 0; const take = () => X.goods[g++ % X.goods.length], days = spread(sys.history ?? { c, off: () => false }, r, n, r.int(36, 44));
  X.wrong = plans.map(([ccy, slip], i) => ({ ccy, slip, day: days[i], stay: r.int(1, 3), over: r.chance(.5), items: [take(), ...(r.chance(.4) ? [take()] : [])] }));
  const like = sorts(sys, '21/rate', ['same', 'moved', 'undone', 'unused']), some = (sort, ccys) => like.filter(x => x === sort).map(() => ({ ccy: r.pick(ccys), day: addDays(c.start, r.int(60, 560)), item: take() }));
  X.same = some('same', ['USD', 'EUR']); X.moved = some('moved', ['USD', 'EUR', 'GBP']); X.undone = some('undone', ['GBP', 'EUR']); X.unused = some('unused', ['GBP', 'EUR']);
  // The first one comes early, the others and the look-alikes in any order
  const way = () => ({ ccy: r.pick(['EUR', 'USD', 'GBP']), kind: r.pick(['old', 'swapped currency', 'digit', 'turned']) }), kinds = [way(), ...r.shuffle([...Array.from({ length: many(sys, '21/fixed', 3, 7) - 1 }, way), ...sorts(sys, '21/fixed', ['cover', 'repaired', 'deleted']).map(kind => ({ ccy: r.pick(['EUR', 'USD', 'GBP']), kind }))])];
  X.fixed = spread({ c }, r, kinds.length, r.int(12, 18), 140).map((day, i) => ({ day, ...kinds[i], item: take() }));
  const cost = { USD: 84, EUR: 94, GBP: 109 }, offered = new Set(); X.source = (ccy, m) => X.firms.find(f => f.waers === ccy && offered.has(f.lifnr + m.matnr));
  const give = (ccy, m) => { const v = r.pick(X.firms.filter(f => f.waers === ccy)); if (!X.source(ccy, m)) { offered.add(v.lifnr + m.matnr); offer(sys, c, r, v, m, r2(m.price / cost[ccy]), { days: 30 }); } };
  for (const w of X.wrong) for (const m of w.items) give(w.ccy, m); for (const w of [...X.same, ...X.moved, ...X.undone, ...X.fixed]) give(w.ccy, w.item);
}
const opening = (sys, c) => { const r = sys.rng.fork('chains/21/stock'); openingStock(sys, c, bag(sys, NR).goods.map(m => ({ matnr: m.matnr, menge: r.int(18, 60) })), 'Stock imported spares'); };

function history(h) {
  const { sys, U, c } = h, { db } = sys, r = h.rng, X = bag(sys, NR), B = buying(h, r), P = purchase(h, NR, r), S = sale(h, r); closing(h);
  const used = new Set(), free = d => { d = midweek(h, d); while ([...used].some(x => Math.abs(daysBetween(x, d)) < 6)) d = midweek(h, addDays(d, 5)); used.add(d); return d; }, ukurs = (ccy, d) => rateOn(db, ccy, 'INR', d).ukurs, rate = (e, ccy, u, date = e.date) => must(h, NR, e, 'OB08', U.accountant, { fcurr: ccy, date, ukurs: +u.toFixed(5) }), qty = (m, l) => Math.max(10, Math.round(l * 100000 / m.price));
  // An order abroad: some weeks before the goods come
  const order = (e, ccy, items, more, then) => { const v = X.source(ccy, items[0].m); P.order(e, v, items.filter(i => X.source(ccy, i.m) === v), { days: 32, ...more }, then); };
  // What came in is sold in the weeks after it
  const sell = (from, m, n) => { for (let i = 0; i < n; i++) S.whole(addDays(from, 2 + i * r.int(5, 9)), r.pick(X.buyers), [{ matnr: m.matnr, menge: r.int(4, 16) }], {}, r.int(26, 48)); };
  const into = (d, days, ccy, items, then) => { let o; at(h, addDays(d, -r.int(33, 36)), clock(r, 10, 15), e => order(e, ccy, items, {}, (f, x) => { o = x; })); at(h, d, plus('110000', r.int(0, 15000)), e => { if (o) { const g = B.receive(e, o); if (g) then?.(e, o, g); } }); };
  const billLater = (o, g, d) => at(h, d, clock(r, 10, 16), e => B.bill(e, o, g));

  for (const w of X.wrong) {
    const d = w.day = free(w.day), until = addDays(d, w.stay); let right;
    at(h, d, `09${pad(r.int(5, 50), 2)}00`, e => { right = ukurs(w.ccy, e.date) * r.int(996, 1006) / 1000; const typed = SLIPS[w.slip](right, ukurs('USD', e.date)); if (rate(e, w.ccy, typed)) w.typed = typed; });
    at(h, until, `09${pad(r.int(5, 50), 2)}00`, e => w.typed && rate(e, w.ccy, right * r.int(998, 1003) / 1000, w.over ? d : e.date));
    w.items.forEach((m, i) => { for (let k = 0; k < (i ? 1 : 2); k++) into(k && w.stay > 1 ? addDays(d, 1) : d, 0, w.ccy, [{ m, menge: qty(m, r.int(6, 16)) }], (e, o, g) => billLater(o, g, k ? e.date : addDays(e.date, r.int(3, 9)))); sell(until, m, r.int(3, 5)); });
  }
  // Typed wrong and put right a quarter of an hour later, before anything was booked. Later that day goods come
  for (const w of X.same) { w.day = free(w.day); at(h, w.day, '070500', e => { const u = ukurs(w.ccy, e.date); rate(e, w.ccy, u + 10); soon(h, e, 700, 1100, r, f => { w.done = !!rate(f, w.ccy, u * 1.003); }); }); into(w.day, 0, w.ccy, [{ m: w.item, menge: qty(w.item, r.int(5, 12)) }], (e, o, g) => billLater(o, g, addDays(e.date, r.int(2, 6)))); sell(addDays(w.day, 3), w.item, 2); }
  // The market moved, so a new rate came in the middle of the month. Large receipts that day
  for (const w of X.moved) { w.day = free(w.day); at(h, w.day, '091500', e => { w.done = !!rate(e, w.ccy, ukurs(w.ccy, e.date) * r.pick([.975, .982, 1.019, 1.027])); }); into(w.day, 0, w.ccy, [{ m: w.item, menge: qty(w.item, r.int(14, 24)) }], (e, o, g) => billLater(o, g, addDays(e.date, r.int(2, 6)))); sell(addDays(w.day, 3), w.item, 2); }
  // Seen the same afternoon: the receipt is taken back and entered again with the right rate
  for (const w of X.undone) {
    const d = w.day = free(w.day); let right; at(h, d, '091000', e => { right = ukurs(w.ccy, e.date); rate(e, w.ccy, right + 10); });
    into(d, 0, w.ccy, [{ m: w.item, menge: qty(w.item, r.int(6, 12)) }], (e, o, g) => soon(h, e, 2400, 5400, r, f => { if (!rate(f, w.ccy, right * 1.002)) return; soon(h, f, 600, 1200, r, k => { if (must(h, NR, k, 'MBST', B.store('1010'), { mblnr: g.mblnr, mjahr: g.mjahr, budat: k.date })) soon(h, k, 300, 900, r, n => { const again = B.receive(n, o); if (again) { w.done = true; billLater(o, again, addDays(n.date, 4)); } }); }); })); sell(addDays(d, 4), w.item, 2);
  }

  // Typed wrong and put right the next morning. No goods came in this currency in between
  for (const w of X.unused) { w.day = free(w.day); at(h, w.day, clock(r, 14, 16), e => { const u = ukurs(w.ccy, e.date); if (rate(e, w.ccy, u - 10)) at(h, addDays(e.date, 1), '083000', f => { w.done = !!rate(f, w.ccy, u * 1.001, e.date); }); }); }

  // The rate in the order itself
  for (const w of X.fixed) at(h, w.day = free(w.day) /* not while a wrong rate counts */, clock(r, 10, 15), e => {
    const now = ukurs(w.ccy, e.date), typed = { old: now * r.int(87, 91) / 100, 'swapped currency': w.ccy === 'USD' ? ukurs('EUR', e.date) : ukurs('USD', e.date), digit: now - 10, turned: SLIPS.swap(now), deleted: now - 10, cover: now * r.pick([1.012, 1.018, 1.024, .985]), repaired: now + 10 }[w.kind], m = w.item;
    order(e, w.ccy, [{ m, menge: qty(m, r.int(7, 18)) }], { wkurs: +typed.toFixed(w.kind === 'old' ? 2 : 4) }, (f, o) => {
      w.ebeln = o.ebeln; if (w.kind === 'repaired') at(h, addDays(f.date, 2), clock(r, 10, 15), g => { w.done = !!must(h, NR, g, 'ME22N', P.buyer(o.v), { ebeln: o.ebeln, header: { wkurs: +(now * 1.004).toFixed(4) } }); });
      const come = (f, o) => at(h, addDays(f.date, r.int(20, 29)), clock(r, 10, 15), g => { const x = B.receive(g, o); if (x) { billLater(o, x, addDays(g.date, r.int(1, 6))); sell(addDays(g.date, 1), m, r.int(2, 4)); } });
      if (w.kind !== 'deleted') return come(f, o); // taken out before the supplier sent anything, and ordered again at the rate of the day
      at(h, addDays(f.date, r.int(1, 4)), clock(r, 10, 15), g => { w.done = !!must(h, NR, g, 'ME22N', P.buyer(o.v), { ebeln: o.ebeln, items: [{ ebelp: o.items[0].ebelp, loekz: true }] }); order({ ...g, time: plus(g.time, 900) }, w.ccy, [{ m, menge: o.items[0].menge }], {}, come); });
    }); });
}

function derive(sys, c) {
  const { db } = sys, X = bag(sys, NR), R = rates(db), sold = [], cases = new Map(), fixed = [];
  // Receipts for orders in foreign money, without those that were taken back
  const rows = db.query(`SELECT b.EBELN o,b.EBELP p,b.GJAHR j,b.BELNR n,b.BUZEI z,b.BUDAT d,b.DMBTR v,b.WRBTR w,b.WAERS c,b.MATNR m,k.KUFIX f,k.WKURS u,k.LIFNR l,k.BEDAT bd FROM EKBE b JOIN EKKO k ON k.MANDT=b.MANDT AND k.EBELN=b.EBELN WHERE b.VGABE='1' AND b.BWART='101' AND b.HSWAE='INR' AND b.WAERS<>'INR' AND b.WRBTR>0 AND b.BUDAT>=? AND NOT EXISTS (SELECT 1 FROM MSEG s WHERE s.MANDT=b.MANDT AND s.MATNR=b.MATNR AND s.WERKS=b.WERKS AND s.SMBLN=b.BELNR AND s.SJAHR=b.GJAHR AND s.SMBLP=b.BUZEI) ORDER BY b.BUDAT,b.BELNR,b.BUZEI`, c.start), off = (a, b) => Math.abs(a / b - 1) > .05;
  for (const x of rows) { x.ref = R.ref(x.c, x.d)?.v; if (!x.ref || ['JPY', 'KWD'].includes(x.c)) continue; if (x.f === 'X') { const at = R.ref(x.c, x.bd)?.v; if (at && off(x.u, at)) { const y = fixed.find(y => y.ebeln === x.o); if (y) y.rows.push(x); else fixed.push({ ebeln: x.o, ccy: x.c, u: x.u, at, rows: [x] }); } } else if (off(x.v / x.w, x.ref)) { const k = `${x.c}/${R.row(x.c, x.d).day}`; if (!cases.has(k)) cases.set(k, []); cases.get(k).push(x); } }
  const all = [...cases.values(), ...fixed.map(f => f.rows)], bills = soldBills(db, [...new Set(all.flat().map(x => x.m))].filter(m => m && ['HAWA', 'FERT'].includes(db.one('MARA', { MATNR: m })?.MTART)));
  // What follows from a receipt: the bill for it, its payment, and the first sales of the goods
  const follow = list => { const out = []; for (const x of list) { out.push([x.d, `MKPF:${x.n}/${x.j}`]); for (const i of db.select('EKBE', { EBELN: x.o, EBELP: x.p, VGABE: '2' }).filter(i => i.SHKZG === 'S')) { const h = db.one('RBKP', { BELNR: i.BELNR, GJAHR: i.GJAHR }), b = books(db, 'RMRP', i.BELNR + i.GJAHR); if (!h || h.STBLG || i.BUDAT < x.d || i.LFBNR && i.LFBNR !== x.n) continue; out.push([i.BUDAT, `RBKP:${i.BELNR}/${i.GJAHR}`]); const p = b && cleared(db, 'BSAK', b.BUKRS, h.LIFNR, b); if (p) out.push([p.day, p.step]); } }
    for (const m of new Set(list.map(x => x.m))) { const first = list.find(x => x.m === m).d; out.push(...(bills.get(m) || []).filter(b => b.day > first).slice(0, 3).map(b => [b.day, `VBRK:${b.vbeln}`])); } return out; }, wrong = list => sums(list.map(x => Math.abs(x.v - x.w * x.ref)));
  for (const [key, list] of [...cases].sort((a, b) => a[0] < b[0] ? -1 : 1)) { const [f, d] = key.split('/'), used = list[0].v / list[0].w; sys.truth.push({ kind: WRONG, sub: 'settings', key, amount: wrong(list), chain: chain(`TCURR:M/${f}/INR/${GD(d)}`, follow(list)), fact: `${list.length} receipts booked at ${used.toFixed(4)} INR for one ${f}, the rates around it are near ${list[0].ref.toFixed(4)}`, note: 'the table is right again, the stock value, the exchange difference and the margin of the goods are not' }); }
  for (const f of fixed) sys.truth.push({ kind: FIXED, sub: 'transactions', key: f.ebeln, amount: wrong(f.rows), chain: chain(`EKKO:${f.ebeln}`, follow(f.rows)), fact: `order with a fixed rate of ${f.u} INR for one ${f.ccy}, the rate of that day was ${f.at.toFixed(4)}`, note: 'receipt and bill agree with each other, so nobody is stopped; the difference shows at the payment and in the margin' });
  const no = (kind, key, fact, note) => sys.truth.push({ kind: kind + '_DECOY', sub: kind === WRONG ? 'settings' : 'transactions', key, fact, expected: 'no finding', note });
  for (const [l, fact, note] of [[X.same, 'a wrong rate typed in the morning', 'put right some minutes later, nothing was booked at it (DBTABLOG)'], [X.moved, 'a new rate in the middle of the month with large receipts', 'the market moved a few percent, the rates after it agree'], [X.undone, 'a receipt booked at a wrong rate', 'taken back the same day and entered again at the right rate'], [X.unused, 'a wrong rate that stood in the table until the next morning', 'no goods came in this currency that day, so nothing was booked at it']]) for (const w of l) if (w.done && !cases.has(`${w.ccy}/${w.day}`)) no(WRONG, `${w.ccy}/${w.day}`, fact, note);
  const why = { cover: 'the rate of a forward contract, one or two percent from the market', repaired: 'a wrong rate that the buyer corrected before the goods came (change document)', deleted: 'the item was deleted before anything came, and ordered again at the rate of the day' };
  for (const w of X.fixed) if (w.ebeln && why[w.kind] && !fixed.some(f => f.ebeln === w.ebeln) && (w.kind === 'cover' || w.done)) no(FIXED, w.ebeln, 'order with a fixed exchange rate', why[w.kind]);
}

export default { kinds: [WRONG, FIXED], needs: ['finance', 'sales', 'edges'], master, opening, history, derive, verify: nothingBad(NR), handlers: { OB08 }, tcodes: { OB08: { text: 'C FI Maintain Table TCURR', pgm: 'SAPL0F00', dynpro: '0100', obj: '', fields: [] } }, moreTcodes: { Z_FI_GL_CLOSING: 'OB08' } };
